delete from public.alert_job_expectations where jobname = 'poll-closed';

select public.unnote_migration('20261211120100_poll_closed_health_alerts.sql');
