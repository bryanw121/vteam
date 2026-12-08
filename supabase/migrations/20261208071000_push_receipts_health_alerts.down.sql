-- Undo: the alerts no longer know check-push-receipts.
delete from public.alert_job_expectations where jobname = 'check-push-receipts';

select public.unnote_migration('20261208071000_push_receipts_health_alerts.sql');
