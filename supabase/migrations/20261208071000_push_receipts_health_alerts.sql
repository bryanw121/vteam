-- The phone and email alerts know the new daily job (check-push-receipts, Dec 8 2026). The full list, so
-- scripts/job-health.test.mjs can check it against EXPECTATIONS in scripts/job-health.mjs.
-- no-test: data only (alert thresholds), checked by job-health.test.mjs
insert into public.alert_job_expectations (jobname, max_age_minutes) values
  ('award-event-points', 45),
  ('event-reminders', 30),
  ('new-game-alerts', 30),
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

select public.note_migration('20261208071000_push_receipts_health_alerts.sql');
