-- Spending points always failed (found by pgTAP's ad_free test, #439): apply_point_event() added
-- every ledger row with INSERT ... ON CONFLICT DO UPDATE, and Postgres checks the proposed row
-- (balance = the negative amount) against CHECK (balance >= 0) before it sees the conflict.
-- A debit now updates the existing balance; a credit still inserts or adds. A debit with no
-- balance row still fails the check, as it should.
create or replace function public.apply_point_event()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.amount < 0 then
    update public.point_balances
       set balance = balance + new.amount, updated_at = now()
     where user_id = new.user_id;
    if found then return null; end if;
  end if;
  insert into public.point_balances (user_id, balance, updated_at)
  values (new.user_id, new.amount, now())
  on conflict (user_id) do update
    set balance = public.point_balances.balance + excluded.balance,
        updated_at = now();
  return null;
end;
$function$;
