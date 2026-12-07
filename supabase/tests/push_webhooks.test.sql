-- Push webhooks (#541): every notification and every chat message reaches its push function,
-- authenticated with the database's own secret. On Dec 5 2026 live's dashboard webhook sent a
-- stale service-role key (every push 401) and chat had no webhook at all. Requests are pg_net
-- rows queued in this transaction and rolled back, so nothing is sent.
begin;
select plan(9);

-- The secret the migration made. Vault rows aren't in the schema copy CI loads, so a test that
-- needs one makes it (Dec 6 2026: this passed on #547 itself, where the migration ran fresh, and
-- failed on every PR after it merged; scripts/test-vault-secrets.test.mjs now checks every test).
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_webhook_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'push_webhook_secret');
  end if;
end
$$;

-- Without the project URL (beta) nothing is sent.
do $$
declare v_user uuid := tests.create_user('push_amy'); v_q bigint;
begin
  delete from vault.secrets where name = 'project_url';
  select count(*) into v_q from net.http_request_queue;
  insert into public.notifications (user_id, notification_type, title, body) values (v_user, 'event_reminder', 'Open play at 4:00 PM', 'Starts soon');
  perform set_config('t.beta_quiet', ((select count(*) from net.http_request_queue) = v_q)::text, true);
  perform set_config('t.user', v_user::text, true);
end
$$;
select ok(current_setting('t.beta_quiet')::boolean, 'no project_url: a notification sends nothing');

-- With it, a notification goes to send-notification-push with the secret.
do $$
declare r record;
begin
  perform vault.create_secret('https://example.supabase.co/', 'project_url');
  insert into public.notifications (user_id, notification_type, title, body) values (current_setting('t.user')::uuid, 'event_reminder', 'Pushed', 'Starts soon');
  select * into r from net.http_request_queue order by id desc limit 1;
  perform set_config('t.n_url', r.url, true);
  perform set_config('t.n_secret', coalesce(r.headers->>'x-webhook-secret', ''), true);
  perform set_config('t.n_type', convert_from(r.body, 'utf8')::jsonb->>'type', true);
  perform set_config('t.n_title', convert_from(r.body, 'utf8')::jsonb->'record'->>'title', true);
  perform set_config('t.n_bearer', (r.headers ? 'Authorization')::text, true);
end
$$;
select is(current_setting('t.n_url'), 'https://example.supabase.co/functions/v1/send-notification-push', 'a notification calls send-notification-push');
select is(current_setting('t.n_secret'), public.push_webhook_secret(), 'with the database secret in x-webhook-secret');
select ok(length(public.push_webhook_secret()) >= 32, 'the secret is long enough for the functions to accept');
select ok(not current_setting('t.n_bearer')::boolean, 'and no service-role key in the request');
select is(current_setting('t.n_type') || ' ' || current_setting('t.n_title'), 'INSERT Pushed', 'the body is the webhook payload the function parses');

-- Chat messages have their own webhook.
select ok(exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
                  where c.relname = 'messages' and t.tgname = 'messages_push_webhook' and not t.tgisinternal),
          'messages INSERT calls send-chat-push');

-- Players can't read the secret or send pushes themselves.
select ok(not has_function_privilege('authenticated', 'public.push_webhook_secret()', 'execute')
          and not has_function_privilege('anon', 'public.push_webhook_secret()', 'execute'),
          'players cannot read the push secret');
select ok(not has_function_privilege('authenticated', 'public.push_webhook_call(text, text, jsonb)', 'execute'),
          'players cannot call the push webhook');

select * from finish();
rollback;
