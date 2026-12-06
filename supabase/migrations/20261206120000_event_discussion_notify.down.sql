drop trigger if exists trg_event_comments_discussion on public.event_comments;
drop function if exists public.notify_on_event_discussion();

delete from public.notifications where notification_type = 'event_discussion';
update public.user_settings
   set notification_prefs = jsonb_set(jsonb_set(notification_prefs,
         '{in_app}', coalesce(notification_prefs->'in_app', '{}'::jsonb) - 'event_discussion', true),
         '{push}', coalesce(notification_prefs->'push', '{}'::jsonb) - 'event_discussion', true)
 where notification_prefs->'in_app' ? 'event_discussion' or notification_prefs->'push' ? 'event_discussion';
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved', 'added_to_game', 'removed_from_game', 'teammate_left', 'team_spots_open', 'credit_expiring', 'credit_expired'
  ])
);

select public.unnote_migration('20261206120000_event_discussion_notify.sql');
