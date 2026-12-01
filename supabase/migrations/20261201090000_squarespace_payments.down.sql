-- Undo 20261201090000_squarespace_payments.sql.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'payment-holds';
  end if;
end $$;
-- Keys of connected stores leave Vault with them.
delete from vault.secrets where id in (select key_secret_id from public.payment_stores where key_secret_id is not null);
drop trigger if exists trg_event_attendees_payment_hold on public.event_attendees;
drop function if exists public.start_payment_hold();
drop function if exists public.remove_payment_store(uuid);
drop function if exists public.payment_store_key(uuid);
drop function if exists public.save_payment_store(uuid, uuid, text, text, text);
drop function if exists public.record_payment_matches(uuid, jsonb, jsonb);
drop function if exists public.payment_sync_work(uuid);
drop function if exists public.release_expired_payment_holds();
drop function if exists public.set_payment_alt_email(uuid, text);
drop function if exists public.payment_hold_minutes();
drop function if exists public.set_event_payment_link(uuid, uuid, text, text, text, text, integer);
drop table if exists public.payment_order_items;
drop table if exists public.event_payment_holds;
drop table if exists public.event_payment_links;
drop function if exists public.is_event_host_or_cohost(uuid);
drop table if exists public.payment_stores;
drop function if exists public.can_use_payment_store(uuid);
