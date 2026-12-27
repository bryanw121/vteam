-- Running late (#800): a player who is going tells the host "10 min late" in one tap. The host and
-- co-hosts get one inbox row and push per late player and game, and the roster shows the minutes.
-- Additive: two nullable columns, a guard trigger, one RPC, a notification type.

alter table public.event_attendees
  add column if not exists late_minutes smallint,
  add column if not exists late_at timestamptz;

alter table public.event_attendees drop constraint if exists event_attendees_late_minutes_check;
alter table public.event_attendees add constraint event_attendees_late_minutes_check
  check (late_minutes is null or late_minutes in (5, 10, 15, 30));

-- Only set_running_late writes the late columns: a direct insert or update keeps them as they were
-- (the host's own roster writes, team moves and no-show flags never touch them).
create or replace function public.guard_running_late()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('vteam.running_late', true), '') = 'on' then
    return NEW;
  end if;
  if TG_OP = 'INSERT' then
    NEW.late_minutes := null;
    NEW.late_at := null;
  elsif NEW.late_minutes is distinct from OLD.late_minutes or NEW.late_at is distinct from OLD.late_at then
    NEW.late_minutes := OLD.late_minutes;
    NEW.late_at := OLD.late_at;
  end if;
  return NEW;
end;
$$;
revoke all on function public.guard_running_late() from public, anon, authenticated;

drop trigger if exists trg_event_attendees_running_late on public.event_attendees;
create trigger trg_event_attendees_running_late
  before insert or update on public.event_attendees
  for each row execute function public.guard_running_late();

alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved', 'added_to_game', 'removed_from_game', 'teammate_left', 'team_spots_open', 'credit_expiring', 'credit_expired', 'event_discussion', 'poll_game', 'club_poll_closed', 'running_late'
  ])
);

-- ─── set_running_late(event, minutes) ────────────────────────────────────────
-- The caller's own row only, while they are going (not the creator), from 2 hours before the start
-- to 30 minutes after it. 5, 10, 15 or 30; null takes it back. At most 6 changes a game.
-- Each refusal's message is the player's words (the app shows it as it is).
create or replace function public.set_running_late(p_event_id uuid, p_minutes smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  ev record;
  who text;
  v_key text;
begin
  if v_uid is null then
    raise exception 'Sign in to tell the host.' using errcode = '42501';
  end if;
  if p_minutes is not null and p_minutes not in (5, 10, 15, 30) then
    raise exception 'Pick 5, 10, 15 or 30 minutes.' using errcode = '22023';
  end if;

  select e.id, e.title, e.created_by, (e.event_date at time zone 'UTC') as starts_at
    into ev
  from public.events e
  where e.id = p_event_id and e.cancelled_at is null;
  if not found then
    raise exception 'This game isn''t on any more.' using errcode = 'P0001';
  end if;
  if ev.created_by = v_uid then
    raise exception 'You''re hosting this game.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.event_attendees a
                  where a.event_id = p_event_id and a.user_id = v_uid and a.status = 'attending') then
    raise exception 'Only players who are going can say they''re late.' using errcode = 'P0001';
  end if;
  if now() < ev.starts_at - interval '2 hours' or now() > ev.starts_at + interval '30 minutes' then
    raise exception 'You can say you''re late from 2 hours before the start.' using errcode = 'P0001';
  end if;

  perform public.enforce_rate_limit('running_late:' || v_uid::text || ':' || p_event_id::text, 6, 86400);

  perform set_config('vteam.running_late', 'on', true);
  update public.event_attendees
     set late_minutes = p_minutes,
         late_at = case when p_minutes is null then null else now() end
   where event_id = p_event_id and user_id = v_uid;
  perform set_config('vteam.running_late', '', true);

  v_key := 'late:' || p_event_id::text || ':' || v_uid::text;
  if p_minutes is null then
    delete from public.notifications
     where notification_type = 'running_late' and group_key = v_key and read_at is null;
    return;
  end if;

  select coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username, 'A player')
    into who
  from public.profiles p where p.id = v_uid;
  who := coalesce(who, 'A player');

  -- Best effort: telling the host must never undo the player's own note.
  begin
    insert into public.notifications (user_id, notification_type, title, body, data, group_key)
    select r.user_id, 'running_late',
           coalesce(nullif(btrim(ev.title), ''), 'Your game'),
           who || ' is running ' || p_minutes || ' min late.',
           jsonb_build_object('event_id', p_event_id, 'user_id', v_uid, 'minutes', p_minutes,
                              'deep_link', '/event/' || p_event_id::text || '?tab=1'),
           v_key
    from (
      select ev.created_by as user_id
      union
      select c.user_id from public.event_cohosts c where c.event_id = p_event_id
    ) r
    where r.user_id is not null
      and r.user_id <> v_uid
      -- Until a host has their own running_late key, it follows late_dropout (the same Games I host switch).
      and public.notification_pref_enabled(r.user_id, 'in_app',
            case when exists (select 1 from public.user_settings us
                               where us.user_id = r.user_id and us.notification_prefs->'in_app' ? 'running_late')
                 then 'running_late' else 'late_dropout' end)
    -- A change (10 -> 15) updates the unread row; the push webhook fires on insert only.
    on conflict (user_id, group_key) where read_at is null and group_key is not null
    do update set body = excluded.body, data = excluded.data, last_activity_at = now();
  exception when others then
    raise warning 'set_running_late: %', sqlerrm;
  end;
end;
$$;
revoke all on function public.set_running_late(uuid, smallint) from public, anon;
grant execute on function public.set_running_late(uuid, smallint) to authenticated;

-- Hosts who switched late dropouts off (inbox or push) get running late off too, so the push
-- function, which reads push.<type> with a missing key as on, matches their Games I host switch.
update public.user_settings
   set notification_prefs = jsonb_set(notification_prefs, '{push,running_late}', 'false'::jsonb, true)
 where notification_prefs->'push'->>'late_dropout' = 'false'
   and not (coalesce(notification_prefs->'push', '{}'::jsonb) ? 'running_late');
update public.user_settings
   set notification_prefs = jsonb_set(notification_prefs, '{in_app,running_late}', 'false'::jsonb, true)
 where notification_prefs->'in_app'->>'late_dropout' = 'false'
   and not (coalesce(notification_prefs->'in_app', '{}'::jsonb) ? 'running_late');

select public.note_migration('20261227200000_running_late.sql');
