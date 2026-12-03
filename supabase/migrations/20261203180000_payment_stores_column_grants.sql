-- Settings -> Payments showed no store after one was connected (Dec 3 2026). payment_stores is read
-- column by column, and removed_at (20261202190000) and can_read_refunds (20261202210000) were added
-- without a grant, so the app's store read failed with "permission denied" for every host.
-- Guard: __tests__/columnGrants.test.ts (every column an app read names must be granted).
grant select (removed_at, can_read_refunds) on public.payment_stores to authenticated;

select public.note_migration('20261203180000_payment_stores_column_grants.sql');
