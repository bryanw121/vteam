do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'check-push-receipts';
  end if;
end
$$;

delete from public.alert_job_expectations where jobname = 'check-push-receipts';

select public.unnote_migration('20261208070000_check_push_receipts_health_alerts.sql');
