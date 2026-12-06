-- Undo: the alerts no longer know expire-payment-credits.
delete from public.alert_job_expectations where jobname = 'expire-payment-credits';

select public.unnote_migration('20261206031000_credit_expiry_health_alerts.sql');
