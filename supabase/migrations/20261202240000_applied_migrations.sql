-- Which migration files have been applied, recorded by the files themselves (#439 guard).
--
-- #439 merged 20261129010000_ingest_schelagg_rows.sql and it was never applied to live or beta;
-- the drift check only knew about migrations that went through beta's ledger, so nothing noticed
-- for days. From this file on, every migration ends with
--   select public.note_migration('<its own file name>');
-- (and its .down.sql with unnote_migration), so applying a file anywhere records it, with no
-- separate step to forget. scripts/migration-safety.mjs requires the line; scripts/schema-drift.mjs
-- fails when a file in the checkout is missing on beta (PRs) or live (main, daily, the deploy gate).

create table public.applied_migrations (
  name text primary key check (name ~ '^[0-9]{14}_[a-z0-9_]+\.sql$'),
  applied_at timestamptz not null default now()
);
alter table public.applied_migrations enable row level security;
revoke all on public.applied_migrations from anon, authenticated;

create or replace function public.note_migration(p_name text)
returns void language sql security definer set search_path = public as $$
  insert into public.applied_migrations (name) values (p_name) on conflict (name) do nothing
$$;
revoke all on function public.note_migration(text) from public, anon, authenticated;

create or replace function public.unnote_migration(p_name text)
returns void language sql security definer set search_path = public as $$
  delete from public.applied_migrations where name = p_name
$$;
revoke all on function public.unnote_migration(text) from public, anon, authenticated;

/** File names only (they are public in the repository), for the drift check's anon key. */
create or replace function public.applied_migration_names()
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(name order by name), '{}') from public.applied_migrations
$$;
revoke all on function public.applied_migration_names() from public;
grant execute on function public.applied_migration_names() to anon, authenticated;

-- Everything already applied when this started (checked against live's objects on Dec 2 2026).
insert into public.applied_migrations (name) values
  ('20250328120000_event_comments.sql'),
  ('20260329120000_list_query_indexes.sql'),
  ('20260329140000_event_headcount_views.sql'),
  ('20260331120000_event_comment_announcements.sql'),
  ('20260331140000_event_court_slots.sql'),
  ('20260402120000_notifications_inbox.sql'),
  ('20260402120100_notifications_triggers.sql'),
  ('20260414120000_chat_silences.sql'),
  ('20260414120100_profiles_skill_level.sql'),
  ('20260419000000_skill_level_d_c_b_bb_a.sql'),
  ('20260419120000_club_creation_and_location.sql'),
  ('20260419193138_major_cities_club_location.sql'),
  ('20260421120000_club_posts.sql'),
  ('20260423120000_tournaments.sql'),
  ('20260810044943_grant_vex_spirit_badge_jexyissexy.sql'),
  ('20260810045059_grant_vex_spirit_badge_rikaboy0.sql'),
  ('20260811030000_event_card_attendee_previews_rpc.sql'),
  ('20260812120000_events_requires_approval.sql'),
  ('20261024120000_rls_wrap_auth_calls.sql'),
  ('20261024120100_index_foreign_keys.sql'),
  ('20261024120200_event_capacity_enforcement.sql'),
  ('20261024120300_maintenance_cleanup.sql'),
  ('20261024120400_app_config_min_version.sql'),
  ('20261024120500_push_receipts.sql'),
  ('20261024130000_external_sessions.sql'),
  ('20261025120000_tournament_rpcs.sql'),
  ('20261025180000_enforce_join_approval.sql'),
  ('20261025193000_ingest_schelagg_feed.sql'),
  ('20261025200000_events_surface.sql'),
  ('20261025210000_location_and_banners.sql'),
  ('20261025220000_get_feed_span.sql'),
  ('20261026090000_app_events.sql'),
  ('20261026100000_schema_fingerprint.sql'),
  ('20261026110000_schema_pending_changes.sql'),
  ('20261028120000_privacy_private_reads.sql'),
  ('20261028120100_revoke_email_lookup.sql'),
  ('20261028120200_rate_limit_core.sql'),
  ('20261028120300_conversation_members_insert.sql'),
  ('20261028130000_account_deletion.sql'),
  ('20261028140000_rate_limits.sql'),
  ('20261028160000_definer_search_path.sql'),
  ('20261028160100_fix_cheers_reminder_type.sql'),
  ('20261028160200_terms_acceptance.sql'),
  ('20261028170000_points_ledger.sql'),
  ('20261028170100_ads.sql'),
  ('20261028170200_ad_free_redeem.sql'),
  ('20261028180000_event_payments.sql'),
  ('20261028180100_club_place_location.sql'),
  ('20261028203031_badge_art.sql'),
  ('20261028203837_friends.sql'),
  ('20261028204038_tournament_registration_rules.sql'),
  ('20261028205312_tournament_trophies.sql'),
  ('20261031032200_drop_admin_club_insert_policy.sql'),
  ('20261031050000_app_events_daily.sql'),
  ('20261031180000_enable_pg_net.sql'),
  ('20261101090000_event_reminders.sql'),
  ('20261104120000_add_elemental_profile_borders.sql'),
  ('20261104190000_event_no_show.sql'),
  ('20261107070000_user_settings_hidden_feed.sql'),
  ('20261107210000_notification_groups.sql'),
  ('20261109120000_external_programs.sql'),
  ('20261110170000_profiles_guard_username.sql'),
  ('20261110180000_job_health.sql'),
  ('20261110230000_usage_sessions.sql'),
  ('20261111120000_admin_metrics.sql'),
  ('20261111150000_admin_metrics_events.sql'),
  ('20261112090000_metrics_excluded_users.sql'),
  ('20261112190000_event_bring_items.sql'),
  ('20261113010000_user_reports.sql'),
  ('20261113120000_new_game_alerts.sql'),
  ('20261113150000_search_feed.sql'),
  ('20261113180000_club_polls.sql'),
  ('20261113200000_save_event.sql'),
  ('20261113210000_push_tokens_web.sql'),
  ('20261114060000_tournament_divisions.sql'),
  ('20261115120000_program_free_agents.sql'),
  ('20261115190000_job_health_app_crashes.sql'),
  ('20261118200000_save_tournament.sql'),
  ('20261119030000_public_tournament.sql'),
  ('20261119070000_division_fill_and_sets_won.sql'),
  ('20261120030000_admin_traffic_series.sql'),
  ('20261120033000_schelagg_feeds_moved.sql'),
  ('20261120090000_event_court_queues.sql'),
  ('20261120120000_public_tournament_details.sql'),
  ('20261124030000_metrics_skip_bot_sessions.sql'),
  ('20261124230000_tournament_solo_teams.sql'),
  ('20261126020000_tournament_phase_rules.sql'),
  ('20261126040000_tournament_hosting.sql'),
  ('20261126060000_tournament_roster_rules.sql'),
  ('20261126120000_fingerprint_ignore_cron_schedule.sql'),
  ('20261129010000_ingest_schelagg_rows.sql'),
  ('20261201090000_squarespace_payments.sql'),
  ('20261201120000_fix_apply_point_event_debits.sql'),
  ('20261202170000_payment_credit.sql'),
  ('20261202190000_payment_sync_guards.sql'),
  ('20261202210000_payment_refund_sync.sql'),
  ('20261202220000_admin_refund_metrics.sql'),
  ('20261202230000_point_debit.sql')
on conflict do nothing;

select public.note_migration('20261202240000_applied_migrations.sql');
