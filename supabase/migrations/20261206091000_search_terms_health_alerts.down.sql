-- Undo: the alerts no longer know prune-search-terms.
delete from public.alert_job_expectations where jobname = 'prune-search-terms';

select public.unnote_migration('20261206091000_search_terms_health_alerts.sql');
