-- New comments in a game's Discussion notify the people in that game (Bryan, Dec 6 2026: players
-- forming a team there had no way to know anyone had posted; only announcements and @mentions
-- notified, and announcements reached joined players only, never the waitlist).
--
-- Who: players joined or on the waitlist, the host and co-hosts. Never the person who posted,
-- anyone @mentioned in it (they get `user_mentioned`), anyone who silenced the poster, or, for an
-- announcement, joined players (they get `event_announcement`).
-- How often: one `event_discussion` row per player and game while unread (group_key), so the first
-- new comment pushes and later ones fold into it ("3 new comments") without another push, since
-- the push webhook fires on INSERT only. Reading it lets the next comment push again.
-- Switch: Settings → Notifications → My games (the `event_discussion` key, on by default).

alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved', 'added_to_game', 'removed_from_game', 'teammate_left', 'team_spots_open', 'credit_expiring', 'credit_expired', 'event_discussion'
  ])
);

create or replace function public.notify_on_event_discussion()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_title text;
  v_author text;
  v_line text;
begin
  if NEW.deleted_at is not null then
    return NEW;
  end if;

  select coalesce(nullif(btrim(e.title), ''), 'Your game') into v_title
    from public.events e where e.id = NEW.event_id and e.cancelled_at is null;
  if not found then
    return NEW;
  end if;

  select coalesce(nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''), p.username, 'Someone')
    into v_author from public.profiles p where p.id = NEW.user_id;
  v_line := coalesce(v_author, 'Someone') || ': ' || left(regexp_replace(btrim(NEW.body), '\s+', ' ', 'g'), 140);

  insert into public.notifications as n
    (user_id, notification_type, title, body, data, group_key, group_count, last_activity_at)
  select r.user_id, 'event_discussion', v_title || ': new comment', v_line,
         jsonb_build_object('event_id', NEW.event_id, 'comment_id', NEW.id,
                            'deep_link', '/event/' || NEW.event_id::text || '?tab=discussion'),
         'event_discussion:' || NEW.event_id::text, 1, now()
    from (
      select ea.user_id, ea.status from public.event_attendees ea
       where ea.event_id = NEW.event_id and ea.status in ('attending', 'waitlisted')
      union
      select e.created_by, 'host' from public.events e where e.id = NEW.event_id
      union
      select c.user_id, 'host' from public.event_cohosts c where c.event_id = NEW.event_id
    ) r
   where r.user_id is not null
     and r.user_id is distinct from NEW.user_id
     and not (r.user_id = any (coalesce(NEW.mentions, '{}'::uuid[])))
     and not (coalesce(NEW.is_announcement, false) and r.status = 'attending')
     and not exists (select 1 from public.chat_silences s
                      where s.user_id = r.user_id and s.silenced_user_id = NEW.user_id)
     -- Until a player has their own event_discussion key, it follows event_announcement (the same
     -- My games switch; "on" is stored as a missing key, and older app builds don't write this one).
     and public.notification_pref_enabled(r.user_id, 'in_app',
           case when exists (select 1 from public.user_settings us
                              where us.user_id = r.user_id and us.notification_prefs->'in_app' ? 'event_discussion')
                then 'event_discussion' else 'event_announcement' end)
  on conflict (user_id, group_key) where read_at is null and group_key is not null
  do update set
    group_count = n.group_count + 1,
    last_activity_at = now(),
    title = v_title || ': ' || (n.group_count + 1)::text || ' new comments',
    body = excluded.body,
    data = excluded.data;

  return NEW;
end;
$$;
revoke all on function public.notify_on_event_discussion() from public, anon, authenticated;

-- Players who had switched game announcements off (inbox or push) get discussions off too, so the
-- push function, which reads push.<type> with a missing key as on, matches their My games switch.
update public.user_settings
   set notification_prefs = jsonb_set(notification_prefs, '{push,event_discussion}', 'false'::jsonb, true)
 where notification_prefs->'push'->>'event_announcement' = 'false'
   and not (coalesce(notification_prefs->'push', '{}'::jsonb) ? 'event_discussion');
update public.user_settings
   set notification_prefs = jsonb_set(notification_prefs, '{in_app,event_discussion}', 'false'::jsonb, true)
 where notification_prefs->'in_app'->>'event_announcement' = 'false'
   and not (coalesce(notification_prefs->'in_app', '{}'::jsonb) ? 'event_discussion');

drop trigger if exists trg_event_comments_discussion on public.event_comments;
create trigger trg_event_comments_discussion
  after insert on public.event_comments
  for each row execute function public.notify_on_event_discussion();

select public.note_migration('20261206120000_event_discussion_notify.sql');
