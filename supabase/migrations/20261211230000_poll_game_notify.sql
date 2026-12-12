-- A time poll's voters hear first when its game is posted (#673, decided by Bryan Dec 11 2026).
--
-- Before: `link_poll_event` only linked the poll to the game. The members who said "I can do Sat"
-- heard nothing directly; only members with club game alerts on heard, 10–70 minutes later and at
-- most 3 a day (`send_new_game_alerts`). Nothing told the owner the poll had closed either.
--
-- Now:
--   * `link_poll_event(post, event, option, notify)` (new 4-arg version) tells the voters of that
--     option at once with a `poll_game` row (push through the existing webhook), skipping the host,
--     co-hosts, anyone already in the game, anyone who silenced the host and ex-members. It logs
--     them in `game_alert_log`, so the new game alert never pings them again, and calling it twice
--     tells nobody twice. The 2-arg version stays (expand) and links without telling anyone.
--   * pg_cron `poll-closed` (every 10 min) runs `notify_closed_polls()`: owners get one
--     `club_poll_closed` row per time poll when it closes ("Sat · 4:00 PM won. 6 of 9 picked it").
--     `club_polls.closed_notified_at` makes it once per poll.
-- Switch: both types sit in Settings → Notifications → "Clubs and tournaments" (Layout A: a new type
-- joins a group, not a new switch). They follow `club_poll` until they have their own key, here
-- and in `PREF_FOLLOWS` (utils/notificationPrefs.ts).
-- Times are written in America/Chicago, like `new_game_alert_text`: the server has no per-city zone
-- yet. `poll_time_text(ts, zone)` takes the zone, so a second city passes its own.

-- ─── Types ────────────────────────────────────────────────────────────────────
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved', 'added_to_game', 'removed_from_game', 'teammate_left', 'team_spots_open', 'credit_expiring', 'credit_expired', 'event_discussion', 'poll_game', 'club_poll_closed'
  ])
);

-- Anyone who had "Clubs and tournaments" off keeps it off for the new types.
update public.user_settings
   set notification_prefs = jsonb_set(jsonb_set(notification_prefs, '{push,poll_game}', 'false'::jsonb, true), '{push,club_poll_closed}', 'false'::jsonb, true)
 where notification_prefs->'push'->>'club_poll' = 'false';
update public.user_settings
   set notification_prefs = jsonb_set(jsonb_set(notification_prefs, '{in_app,poll_game}', 'false'::jsonb, true), '{in_app,club_poll_closed}', 'false'::jsonb, true)
 where notification_prefs->'in_app'->>'club_poll' = 'false';

-- ─── Column ───────────────────────────────────────────────────────────────────
alter table public.club_polls add column if not exists closed_notified_at timestamptz;
comment on column public.club_polls.closed_notified_at is 'When owners were told the poll closed (#673); null until then. Written by notify_closed_polls only.';

-- ─── Copy ─────────────────────────────────────────────────────────────────────
create or replace function public.poll_time_text(p_at timestamptz, p_zone text default 'America/Chicago')
returns text
language sql
immutable
set search_path to ''
as $$
  select to_char(p_at at time zone p_zone, 'Dy · FMHH12:MI AM')
$$;

-- ─── Tell the voters ──────────────────────────────────────────────────────────
create or replace function public.link_poll_event(p_post_id uuid, p_event_id uuid, p_option_id uuid, p_notify_voters boolean default true)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  me uuid := auth.uid();
  club uuid;
  club_name text;
  opt record;
  ev record;
  going integer;
  v_title text;
  told integer := 0;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select p.club_id into club from public.club_posts p join public.club_polls cp on cp.post_id = p.id where p.id = p_post_id;
  if club is null then
    raise exception 'no such poll' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.club_members m where m.club_id = club and m.user_id = me and m.role = 'owner') then
    raise exception 'only club owners can link a poll' using errcode = '42501';
  end if;
  select e.id, e.title, e.location, e.created_by, e.max_attendees, (e.event_date at time zone 'UTC') as starts_at
    into ev from public.events e where e.id = p_event_id and e.created_by = me and e.club_id = club;
  if not found then
    raise exception 'link an event you host for this club' using errcode = '42501';
  end if;

  update public.club_polls set event_id = p_event_id where post_id = p_post_id;

  if p_option_id is null or not coalesce(p_notify_voters, true) then
    return 0;
  end if;
  select o.id, o.label, o.starts_at into opt from public.club_poll_options o where o.id = p_option_id and o.post_id = p_post_id;
  if not found then
    raise exception 'that option is not in this poll' using errcode = '22023';
  end if;

  select c.name into club_name from public.clubs c where c.id = club;
  select count(*)::integer into going from public.event_attendees a where a.event_id = p_event_id and a.status = 'attending';
  v_title := case
    when opt.starts_at is not null and opt.starts_at <> ev.starts_at
      then 'Your pick ' || opt.label || ' is now ' || public.poll_time_text(ev.starts_at)
    else opt.label || ' won. The game is up'
  end;

  with voters as (
    select v.user_id
      from public.club_poll_votes v
     where v.option_id = p_option_id
       and v.user_id <> ev.created_by
       and exists (select 1 from public.club_members m where m.club_id = club and m.user_id = v.user_id)
       and not exists (select 1 from public.event_cohosts c where c.event_id = p_event_id and c.user_id = v.user_id)
       and not exists (select 1 from public.event_attendees a where a.event_id = p_event_id and a.user_id = v.user_id)
       and not exists (select 1 from public.chat_silences s where s.user_id = v.user_id and s.silenced_user_id = ev.created_by)
       and public.notification_pref_enabled(v.user_id, 'in_app', 'club_poll')
       and public.notification_pref_enabled(v.user_id, 'in_app', 'poll_game')
  ),
  logged as (
    -- Once per player and game, shared with send_new_game_alerts: a second call, or the new game
    -- alert run, finds the row and tells nobody again.
    insert into public.game_alert_log (user_id, event_id)
    select user_id, p_event_id from voters
    on conflict do nothing
    returning user_id
  ),
  sent as (
    insert into public.notifications (user_id, notification_type, title, body, data)
    select l.user_id, 'poll_game', v_title,
           'You picked it. ' || concat_ws(' · ',
             nullif(btrim(coalesce(club_name, '')), ''),
             nullif(btrim(coalesce(ev.location, '')), ''),
             case when ev.max_attendees is not null
               then greatest(ev.max_attendees - going, 0) || ' of ' || ev.max_attendees || ' spots open' end),
           jsonb_build_object('event_id', p_event_id, 'club_id', club, 'post_id', p_post_id, 'deep_link', '/event/' || p_event_id::text)
      from logged l
    returning 1
  )
  select count(*)::integer into told from sent;

  return told;
end;
$$;

comment on function public.link_poll_event(uuid, uuid, uuid, boolean) is
  'Links a time poll to the game made from it and tells that option''s voters at once (#673). Returns how many were told.';

revoke all on function public.link_poll_event(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.link_poll_event(uuid, uuid, uuid, boolean) to authenticated;

-- ─── Tell owners the poll closed ──────────────────────────────────────────────
create or replace function public.notify_closed_polls()
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  sent integer;
begin
  with claimed as (
    -- A poll closed in the last day, not yet told, with no game yet. Claiming it first makes a
    -- concurrent run skip it; a poll that closed long ago (before this job) is left alone.
    update public.club_polls cp
       set closed_notified_at = now()
     where cp.kind = 'time'
       and cp.closes_at is not null
       and cp.closes_at <= now()
       and cp.closes_at > now() - interval '1 day'
       and cp.closed_notified_at is null
       and cp.event_id is null
    returning cp.post_id
  ),
  tallies as (
    select o.post_id, o.id, o.label, o.position,
           (select count(*) from public.club_poll_votes v where v.option_id = o.id)::integer as n
      from public.club_poll_options o
      join claimed c on c.post_id = o.post_id
  ),
  winners as (
    select t.post_id,
           string_agg(t.label, ' and ' order by t.position) as labels,
           count(*)::integer as ties,
           max(t.n) as top
      from tallies t
     where t.n > 0 and t.n = (select max(t2.n) from tallies t2 where t2.post_id = t.post_id)
     group by t.post_id
  ),
  polls as (
    select w.*, p.club_id,
           (select count(distinct v.user_id) from public.club_poll_votes v where v.post_id = w.post_id)::integer as voters
      from winners w
      join public.club_posts p on p.id = w.post_id
  )
  insert into public.notifications (user_id, notification_type, title, body, data)
  select m.user_id, 'club_poll_closed',
         'Your poll closed: ' || p.labels || case when p.ties > 1 then ' tied' else ' won' end,
         p.top || ' of ' || p.voters || ' picked ' || case when p.ties > 1 then 'each' else 'it' end
           || '. Post the game so they can join.',
         jsonb_build_object('club_id', p.club_id, 'post_id', p.post_id, 'deep_link', '/club/' || p.club_id::text)
    from polls p
    join public.club_members m on m.club_id = p.club_id and m.role = 'owner'
   where public.notification_pref_enabled(m.user_id, 'in_app', 'club_poll')
     and public.notification_pref_enabled(m.user_id, 'in_app', 'club_poll_closed');

  get diagnostics sent = row_count;
  return sent;
end;
$$;

revoke all on function public.notify_closed_polls() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron not installed; schedule poll-closed manually';
    return;
  end if;
  perform cron.unschedule(jobid) from cron.job where jobname = 'poll-closed';
  perform cron.schedule('poll-closed', '*/10 * * * *', 'select public.notify_closed_polls()');
end
$$;

-- The phone and email alerts learn the job in 20261211230100_poll_closed_health_alerts.sql.

select public.note_migration('20261211230000_poll_game_notify.sql');
