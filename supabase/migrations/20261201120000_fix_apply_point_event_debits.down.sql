-- Rollback for 20261201120000_fix_apply_point_event_debits.sql (#150).

create or replace function public.apply_point_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.point_balances (user_id, balance, updated_at)
  values (new.user_id, new.amount, now())
  on conflict (user_id) do update
    set balance = public.point_balances.balance + excluded.balance,
        updated_at = now();
  return null;
end;
$$;

revoke all on function public.apply_point_event() from public, anon, authenticated;
