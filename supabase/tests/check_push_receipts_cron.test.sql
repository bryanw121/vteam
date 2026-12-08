-- check-push-receipts runs (Dec 8 2026): its schedule waited for a Vault secret nobody set, so no
-- delivery receipt was ever read. It now calls the function with the database's own secret.
begin;
select plan(3);

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_webhook_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'push_webhook_secret');
  end if;
end
$$;

-- CI's test database is a schema-only copy of beta: pg_cron's jobs are rows, so they're only here
-- while the migration that schedules them has just run in this PR. Schedule it the way that
-- migration does when it's missing (scripts/test-cron-jobs.test.mjs keeps every test doing this).
do $$
begin
  if not exists (select 1 from cron.job where jobname = 'check-push-receipts') then
    perform cron.schedule('check-push-receipts', '*/30 * * * *',
      $job$select public.push_webhook_call('check-push-receipts', 'push_receipts', '{}'::jsonb);$job$);
  end if;
end
$$;

select ok(exists (select 1 from cron.job where jobname = 'check-push-receipts' and active and schedule = '*/30 * * * *'),
          'check-push-receipts is scheduled every 30 minutes');

do $$
declare r record; v_cmd text := (select command from cron.job where jobname = 'check-push-receipts');
begin
  delete from vault.secrets where name = 'project_url';
  perform vault.create_secret('https://example.supabase.co', 'project_url');
  execute v_cmd;
  select * into r from net.http_request_queue order by id desc limit 1;
  perform set_config('t.url', r.url, true);
  perform set_config('t.secret', coalesce(r.headers->>'x-webhook-secret', ''), true);
end
$$;
select is(current_setting('t.url'), 'https://example.supabase.co/functions/v1/check-push-receipts', 'the job calls check-push-receipts');
select is(current_setting('t.secret'), public.push_webhook_secret(), 'with the database secret, no service key');

select * from finish();
rollback;
