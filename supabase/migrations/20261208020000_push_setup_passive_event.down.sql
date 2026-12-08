create or replace function public.metrics_passive_events()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'app_crash', 'app_updated_in_tab', 'appearance_followed', 'banner_shown', 'event_first_paint',
    'feed_first_paint', 'pay_hold_paid', 'pay_hold_released', 'pay_reminder_shown',
    'player_setup_shown', 'recap_shown', 'screen_load_failed', 'screen_view', 'server_unreachable',
    'session_start', 'startup_timing', 'tour_started', 'tour_step_missing', 'tour_step_viewed',
    'web_push_state'
  ]::text[]
$$;

select public.unnote_migration('20261208020000_push_setup_passive_event.sql');
