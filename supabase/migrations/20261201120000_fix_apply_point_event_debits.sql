-- Fix apply_point_event() for negative amounts (debits like redeem_ad_free) (#150):
-- PostgreSQL evaluates CHECK (balance >= 0) on the INSERT VALUES tuple BEFORE
-- ON CONFLICT DO UPDATE fires, so inserting a negative new.amount always failed
-- point_balances_balance_check even when the user had enough points.
-- Updating the existing row first lets debits check (balance + new.amount >= 0),
-- while still falling back to INSERT ... ON CONFLICT for a user's first credit.

create or replace function public.apply_point_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.point_balances
     set balance = balance + new.amount,
         updated_at = now()
   where user_id = new.user_id;
  if not found then
    insert into public.point_balances (user_id, balance, updated_at)
    values (new.user_id, new.amount, now())
    on conflict (user_id) do update
      set balance = public.point_balances.balance + excluded.balance,
          updated_at = now();
  end if;
  return null;
end;
$$;

revoke all on function public.apply_point_event() from public, anon, authenticated;
