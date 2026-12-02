-- Undo 20261202250000_health_alerts.sql.
select public.unnote_migration('20261202250000_health_alerts.sql');
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'health-alerts';
  end if;
end $$;
drop function if exists public.run_health_alerts(boolean);
drop function if exists public.health_problems(boolean);
drop table if exists public.alert_job_expectations;
drop table if exists public.alert_state;
drop table if exists public.alert_config;
