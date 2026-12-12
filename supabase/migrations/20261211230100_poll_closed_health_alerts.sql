-- pg_cron `poll-closed` runs notify_closed_polls() every 10 min (#673), and the phone and email alerts know it.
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

-- The phone and email alerts know the poll-closed job. The full list, so
-- scripts/job-health.test.mjs can check it against EXPECTATIONS in scripts/job-health.mjs.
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
  ('health-alerts', 20),
  ('poll-closed', 30)
on conflict (jobname) do update set max_age_minutes = excluded.max_age_minutes;

select public.note_migration('20261211230100_poll_closed_health_alerts.sql');
