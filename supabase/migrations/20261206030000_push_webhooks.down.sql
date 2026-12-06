-- Undoes 20261206030000_push_webhooks.sql. The dashboard webhook it replaced on live is not
-- restored (it answered 401 to every call); recreate it in the dashboard if ever needed.
drop trigger if exists messages_push_webhook on public.messages;
drop trigger if exists notifications_push_webhook on public.notifications;
drop function if exists public.messages_push_webhook();
drop function if exists public.notifications_push_webhook();
drop function if exists public.push_webhook_call(text, text, jsonb);
drop function if exists public.push_webhook_secret();
delete from vault.secrets where name = 'push_webhook_secret';

select public.unnote_migration('20261206030000_push_webhooks.sql');
