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

select public.note_migration('20261208070000_check_push_receipts_cron.sql');
