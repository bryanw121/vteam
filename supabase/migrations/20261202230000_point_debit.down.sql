-- Undo 20261202230000_point_debit.sql.
create or replace function public.apply_point_event()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  insert into public.point_balances (user_id, balance, updated_at)
  values (new.user_id, new.amount, now())
  on conflict (user_id) do update
    set balance = public.point_balances.balance + excluded.balance,
        updated_at = now();
  return null;
end;
$function$;
