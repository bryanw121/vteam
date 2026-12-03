-- Undo 20261203180000_payment_stores_column_grants: take the two column grants back.
revoke select (removed_at, can_read_refunds) on public.payment_stores from authenticated;

select public.unnote_migration('20261203180000_payment_stores_column_grants.sql');
