-- Push webhooks the database owns (#541).
--
-- On Dec 5 2026 every call from live's dashboard webhook (notifications INSERT →
-- send-notification-push) answered 401: it sent the legacy service-role JWT, which no longer
-- matched the key the function runs with, so no notification had ever been pushed on live. Chat
-- had no webhook at all (messages INSERT → send-chat-push was never created), so no chat message
-- was ever pushed either.
--
-- Both webhooks are now triggers in a migration, authenticated with a secret the database makes
-- itself (push_webhook_secret in Vault, the same pattern as payments_cron_secret): the trigger
-- sends it in x-webhook-secret and the functions read it back with push_webhook_secret(), so a key
-- rotation can't break them again. They need the project's public URL (Vault secret
-- `project_url`, already set on live for the payment timer); without it (beta) they send nothing.
-- The body is the Database Webhook payload the functions already parse.

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_webhook_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'push_webhook_secret', 'notifications/messages triggers → push functions');
  end if;
end
$$;

create or replace function public.push_webhook_secret()
returns text
language sql
stable
security definer
set search_path = public, vault
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'push_webhook_secret'
$$;
revoke all on function public.push_webhook_secret() from public, anon, authenticated;

create or replace function public.push_webhook_call(p_function text, p_table text, p_record jsonb)
returns void
language plpgsql
security definer
set search_path = public, vault, net
as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'push_webhook_secret');
begin
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/' || p_function,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
    body := jsonb_build_object('type', 'INSERT', 'table', p_table, 'schema', 'public', 'record', p_record, 'old_record', null),
    timeout_milliseconds := 5000
  );
end;
$$;
revoke all on function public.push_webhook_call(text, text, jsonb) from public, anon, authenticated;

create or replace function public.notifications_push_webhook()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.push_webhook_call('send-notification-push', 'notifications', to_jsonb(new));
  return new;
end;
$$;
revoke all on function public.notifications_push_webhook() from public, anon, authenticated;

create or replace function public.messages_push_webhook()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.push_webhook_call('send-chat-push', 'messages', to_jsonb(new));
  return new;
end;
$$;
revoke all on function public.messages_push_webhook() from public, anon, authenticated;

-- The dashboard webhook (live only) is replaced; on beta it never existed.
-- contract: the dashboard trigger sent no auth the functions accept (every push 401'd, #541); notifications_push_webhook below replaces it in the same migration, and no app code reads it.
drop trigger if exists send_notification_push on public.notifications;

drop trigger if exists notifications_push_webhook on public.notifications;
create trigger notifications_push_webhook
  after insert on public.notifications
  for each row execute function public.notifications_push_webhook();

drop trigger if exists messages_push_webhook on public.messages;
create trigger messages_push_webhook
  after insert on public.messages
  for each row execute function public.messages_push_webhook();

select public.note_migration('20261206030000_push_webhooks.sql');
