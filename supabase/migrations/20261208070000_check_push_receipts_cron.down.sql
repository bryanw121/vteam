do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'check-push-receipts';
  end if;
end
$$;

select public.unnote_migration('20261208070000_check_push_receipts_cron.sql');
