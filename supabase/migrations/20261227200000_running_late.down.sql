drop function if exists public.set_running_late(uuid, smallint);
drop trigger if exists trg_event_attendees_running_late on public.event_attendees;
drop function if exists public.guard_running_late();

delete from public.notifications where notification_type = 'running_late';
update public.user_settings
   set notification_prefs = jsonb_set(jsonb_set(notification_prefs,
         '{in_app}', coalesce(notification_prefs->'in_app', '{}'::jsonb) - 'running_late', true),
         '{push}', coalesce(notification_prefs->'push', '{}'::jsonb) - 'running_late', true)
 where notification_prefs->'in_app' ? 'running_late' or notification_prefs->'push' ? 'running_late';
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved', 'added_to_game', 'removed_from_game', 'teammate_left', 'team_spots_open', 'credit_expiring', 'credit_expired', 'event_discussion', 'poll_game', 'club_poll_closed'
  ])
);

alter table public.event_attendees drop constraint if exists event_attendees_late_minutes_check;
alter table public.event_attendees drop column if exists late_at;
alter table public.event_attendees drop column if exists late_minutes;

select public.unnote_migration('20261227200000_running_late.sql');
