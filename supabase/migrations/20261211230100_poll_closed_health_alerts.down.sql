do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'poll-closed';
  end if;
end
$$;

delete from public.alert_job_expectations where jobname = 'poll-closed';

select public.unnote_migration('20261211230100_poll_closed_health_alerts.sql');
