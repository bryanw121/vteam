-- Puts #676's poll objects back on beta (Dec 12 2026). Closing the duplicate PR #677 ran its .down.sql there
-- and dropped what 20261211120000_poll_game_notify.sql creates under the same names (link_poll_event 4-arg,
-- notify_closed_polls, club_polls.closed_notified_at, the poll-closed job, the type check). Re-applying that
-- file did nothing on beta: its name was still in applied_migrations, so the cached schema fingerprint
-- (keyed on those names) didn't move. This is the same SQL under a new name. Every statement is idempotent,
-- so on live, which already has it all, it changes nothing.
-- no-test: the same functions as 20261211120000_poll_game_notify.sql, covered by supabase/tests/poll_game.test.sql
--
-- They picked the time, so they hear first (#673, Dec 11 2026).
--
-- Before: a time poll closed with nothing telling its owner, and the game made from it reached the
-- members who picked that time only through the new game alert (members with club alerts on,
-- 10–70 minutes later, at most 3 a day), by when the spots could be gone.
--
-- Now:
--   1. notify_closed_polls() (pg_cron `poll-closed`, every 10 min) tells a club's owners once when
--      one of its time polls closes without a game: `club_poll_closed`, naming the winner.
--   2. link_poll_event(post, event, option, notify): when the owner posts the game from the poll,
--      every member who picked that option is told at once (`poll_game`), and gets a game_alert_log
--      row so the new game alert never pings them for it again. Never the host, a co-host, anyone
--      already on the roster, anyone who silenced the host, or anyone no longer in the club; never
--      twice for one game, and only for the first game linked to the poll.
-- The two-argument link_poll_event is unchanged (older app builds): it links and tells nobody.
-- The 4-argument one has no defaults, so a 2-argument call can't match it.
-- Both new types sit in Settings → Notifications → "Clubs and tournaments", like club_poll.
--
-- Expand only: a nullable column, two notification types, two functions and a cron job.

alter table public.club_polls add column if not exists closed_notified_at timestamptz;
comment on column public.club_polls.closed_notified_at is
  'When notify_closed_polls() told the club''s owners this poll closed (#673). Service-only.';

alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved', 'added_to_game', 'removed_from_game', 'teammate_left', 'team_spots_open', 'credit_expiring', 'credit_expired', 'event_discussion', 'poll_game', 'club_poll_closed'
  ])
);

-- ─── link_poll_event(post, event, option, notify) ────────────────────────────
-- Links the event to the poll (as the 2-argument version does) and, when p_notify_voters, tells the
-- members who picked p_option_id. Returns how many were told.
create or replace function public.link_poll_event(p_post_id uuid, p_event_id uuid, p_option_id uuid, p_notify_voters boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  club uuid;
  club_name text;
  prev_event uuid;
  opt record;
  ev record;
  told integer := 0;
  spots_left integer;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select p.club_id, cp.event_id into club, prev_event
    from public.club_posts p join public.club_polls cp on cp.post_id = p.id
   where p.id = p_post_id;
  if club is null then
    raise exception 'no such poll' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.club_members m where m.club_id = club and m.user_id = me and m.role = 'owner') then
    raise exception 'only club owners can link a poll' using errcode = '42501';
  end if;
  select e.id, e.event_date, e.location, e.max_attendees into ev
    from public.events e where e.id = p_event_id and e.created_by = me and e.club_id = club;
  if not found then
    raise exception 'link an event you host for this club' using errcode = '42501';
  end if;

  update public.club_polls set event_id = p_event_id where post_id = p_post_id;

  -- Only the first game made from a poll tells its voters.
  if not coalesce(p_notify_voters, false) or p_option_id is null
     or (prev_event is not null and prev_event <> p_event_id) then
    return 0;
  end if;
  select o.id, o.label, o.starts_at into opt
    from public.club_poll_options o where o.id = p_option_id and o.post_id = p_post_id;
  if not found then
    raise exception 'that option is not in this poll' using errcode = '22023';
  end if;
  select c.name into club_name from public.clubs c where c.id = club;
  if ev.max_attendees is not null then
    spots_left := greatest(0, ev.max_attendees
      - (select count(*) from public.event_attendees a where a.event_id = ev.id and a.status = 'attending')
      - (select count(*) from public.event_guests g where g.event_id = ev.id and g.status = 'attending'));
  end if;

  with voters as (
    select v.user_id
      from public.club_poll_votes v
     where v.option_id = opt.id
       and v.user_id <> me
       and exists (select 1 from public.club_members m where m.club_id = club and m.user_id = v.user_id)
       and not exists (select 1 from public.event_attendees a where a.event_id = ev.id and a.user_id = v.user_id)
       and not exists (select 1 from public.event_cohosts c where c.event_id = ev.id and c.user_id = v.user_id)
       and not exists (select 1 from public.chat_silences s where s.user_id = v.user_id and s.silenced_user_id = me)
       and not exists (select 1 from public.game_alert_log g where g.event_id = ev.id and g.user_id = v.user_id)
       and public.notification_pref_enabled(v.user_id, 'in_app', 'poll_game')
  ),
  logged as (
    insert into public.game_alert_log (user_id, event_id)
    select user_id, ev.id from voters
    on conflict do nothing
    returning user_id
  ),
  sent as (
    insert into public.notifications (user_id, notification_type, title, body, data)
    select l.user_id, 'poll_game',
           opt.label || ' won. The game is up',
           'You picked it in ' || coalesce(nullif(btrim(club_name), ''), 'your club') || '''s poll.'
             || case when opt.starts_at is not null and opt.starts_at <> ev.event_date
                     then ' The time changed, so check the game.' else '' end
             || case when spots_left is not null then ' ' || spots_left || ' of ' || ev.max_attendees || ' spots open.' else '' end,
           jsonb_build_object('event_id', ev.id, 'club_id', club, 'post_id', p_post_id, 'deep_link', '/event/' || ev.id::text)
      from logged l
    returning 1
  )
  select count(*) into told from sent;
  return told;
end;
$$;

comment on function public.link_poll_event(uuid, uuid, uuid, boolean) is
  'Club polls (#673): the owner links the game made from a poll; with p_notify_voters, the members who picked p_option_id are told at once (poll_game) and skipped by the new game alert. Returns how many were told.';
revoke execute on function public.link_poll_event(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.link_poll_event(uuid, uuid, uuid, boolean) to authenticated;

-- ─── notify_closed_polls() ───────────────────────────────────────────────────
-- Tells each club's owners once when a time poll closes without a game yet. Polls that closed more
-- than a day before this job first runs are only marked, never announced late.
create or replace function public.notify_closed_polls()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
  winners text;
  top integer;
  voters integer;
  told integer := 0;
  n integer;
begin
  for p in
    select cp.post_id, po.club_id, cp.closes_at, cp.event_id
      from public.club_polls cp join public.club_posts po on po.id = cp.post_id
     where cp.kind = 'time' and cp.closes_at is not null and cp.closes_at <= now()
       and cp.closed_notified_at is null
     order by cp.closes_at
     limit 200
     for update of cp skip locked
  loop
    update public.club_polls set closed_notified_at = now() where post_id = p.post_id;
    if p.event_id is not null or p.closes_at < now() - interval '1 day' then
      continue;
    end if;

    select count(distinct v.user_id) into voters from public.club_poll_votes v where v.post_id = p.post_id;
    select max(c) into top from (
      select count(*) as c from public.club_poll_votes v where v.post_id = p.post_id group by v.option_id
    ) t;
    select string_agg(o.label, ' and ' order by o.position) into winners
      from public.club_poll_options o
     where o.post_id = p.post_id
       and coalesce(top, 0) > 0
       and (select count(*) from public.club_poll_votes v where v.option_id = o.id) = top;

    insert into public.notifications (user_id, notification_type, title, body, data)
    select m.user_id, 'club_poll_closed',
           case when winners is null then 'Your poll closed'
                when winners like '% and %' then 'Your poll closed: ' || winners || ' tied'
                else 'Your poll closed: ' || winners || ' won' end,
           case when winners is null then 'Nobody voted.'
                else top || ' of ' || voters || ' picked it. Post the game so they can join.' end,
           jsonb_build_object('club_id', p.club_id, 'post_id', p.post_id, 'deep_link', '/club/' || p.club_id::text)
      from public.club_members m
     where m.club_id = p.club_id and m.role = 'owner'
       and public.notification_pref_enabled(m.user_id, 'in_app', 'club_poll_closed');
    get diagnostics n = row_count;
    told := told + n;
  end loop;
  return told;
end;
$$;

comment on function public.notify_closed_polls() is
  'Club polls (#673): tells club owners once when a time poll without a game closes (club_poll_closed). Run by pg_cron poll-closed every 10 minutes.';
revoke execute on function public.notify_closed_polls() from public, anon, authenticated;

-- Players who had club polls switched off (inbox or push) get the two new types off too, so the
-- push function, which reads push.<type> with a missing key as on, matches their "Clubs and
-- tournaments" switch.
update public.user_settings
   set notification_prefs = jsonb_set(jsonb_set(notification_prefs,
         '{push,poll_game}', 'false'::jsonb, true), '{push,club_poll_closed}', 'false'::jsonb, true)
 where notification_prefs->'push'->>'club_poll' = 'false';
update public.user_settings
   set notification_prefs = jsonb_set(jsonb_set(notification_prefs,
         '{in_app,poll_game}', 'false'::jsonb, true), '{in_app,club_poll_closed}', 'false'::jsonb, true)
 where notification_prefs->'in_app'->>'club_poll' = 'false';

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

-- The phone and email alerts know the poll-closed job (#673) too. The full list, so
-- scripts/job-health.test.mjs can check it against EXPECTATIONS in scripts/job-health.mjs.
insert into public.alert_job_expectations (jobname, max_age_minutes) values
  ('award-event-points', 45),
  ('event-reminders', 30),
  ('new-game-alerts', 30),
  ('poll-closed', 30),
  ('ingest-schelagg-feed', 150),
  ('ingest-schelagg-programs', 270),
  ('kudos-reminders', 30),
  ('prune-app-events', 1560),
  ('prune-app-online', 1560),
  ('expire-payment-credits', 150),
  ('prune-search-terms', 1560),
  ('payment-holds', 10),
  ('prune-rate-limits', 150),
  ('sample-app-online', 10),
  ('vclub-maintenance-cleanup', 1560),
  ('check-push-receipts', 120),
  ('health-alerts', 20)
on conflict (jobname) do update set max_age_minutes = excluded.max_age_minutes;

select public.note_migration('20261212020000_restore_poll_game_notify.sql');
