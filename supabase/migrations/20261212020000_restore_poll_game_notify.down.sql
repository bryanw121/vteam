-- Undoes what 20261212020000_restore_poll_game_notify.sql put back on beta: the same objects as
-- 20261211120000_poll_game_notify.down.sql drops. Never run on live (live keeps #676's migration); on beta a
-- rollback by script refuses it anyway (rollbackConflicts: main creates these).
-- Undoes 20261211120000_poll_game_notify.sql: the poll-closed job, the two functions, the two
-- notification types (and their rows and switches) and the column.

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'poll-closed';
  end if;
end
$$;
drop function if exists public.notify_closed_polls();
drop function if exists public.link_poll_event(uuid, uuid, uuid, boolean);

delete from public.notifications where notification_type in ('poll_game', 'club_poll_closed');
update public.user_settings
   set notification_prefs = jsonb_set(jsonb_set(notification_prefs,
         '{in_app}', coalesce(notification_prefs->'in_app', '{}'::jsonb) - 'poll_game' - 'club_poll_closed', true),
         '{push}', coalesce(notification_prefs->'push', '{}'::jsonb) - 'poll_game' - 'club_poll_closed', true)
 where notification_prefs->'in_app' ?| array['poll_game', 'club_poll_closed']
    or notification_prefs->'push' ?| array['poll_game', 'club_poll_closed'];
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved', 'added_to_game', 'removed_from_game', 'teammate_left', 'team_spots_open', 'credit_expiring', 'credit_expired', 'event_discussion'
  ])
);

alter table public.club_polls drop column if exists closed_notified_at;
delete from public.alert_job_expectations where jobname = 'poll-closed';

select public.unnote_migration('20261212020000_restore_poll_game_notify.sql');
