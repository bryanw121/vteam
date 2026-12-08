-- Read push delivery receipts (Dec 8 2026 notification audit).
--
-- send-chat-push and send-notification-push store each Expo ticket in push_receipts, and
-- check-push-receipts reads Apple's and Google's answers, deleting tokens they say are gone. Its
-- schedule (20261024120500_push_receipts.sql) waited for a service_role_key Vault secret that was
-- never set, so it never ran: no receipt was ever read and dead tokens were only found when a
-- send failed outright. It now runs through push_webhook_call with the database's own secret, like
-- the push triggers (#541); without project_url (beta) the call sends nothing.

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron not installed; schedule check-push-receipts manually';
    return;
  end if;
  perform cron.unschedule(jobid) from cron.job where jobname in ('check-push-receipts', 'vclub-check-push-receipts');
  perform cron.schedule('check-push-receipts', '*/30 * * * *',
    $job$select public.push_webhook_call('check-push-receipts', 'push_receipts', '{}'::jsonb);$job$);
end
$$;

-- The phone and email alerts know the job too. The full list, so scripts/job-health.test.mjs can
-- check it against EXPECTATIONS in scripts/job-health.mjs.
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

select public.note_migration('20261208070000_check_push_receipts_health_alerts.sql');
