-- Spending points (any negative ledger row), not only ad-free: a debit lowers the balance,
-- an overspend or a debit with nothing to spend is refused by CHECK (balance >= 0).
begin;
select plan(3);

do $$
declare
  v_rich uuid := tests.create_user('spend_rich');
  v_none uuid := tests.create_user('spend_none');
  v_err text;
begin
  insert into public.point_events (user_id, amount, reason) values (v_rich, 10, 'pgtap_seed');
  insert into public.point_events (user_id, amount, reason) values (v_rich, -4, 'pgtap_spend');
  perform set_config('t.after_spend', (select balance::text from public.point_balances where user_id = v_rich), true);
  begin
    insert into public.point_events (user_id, amount, reason) values (v_rich, -7, 'pgtap_overspend');
    v_err := 'spent';
  exception when check_violation then v_err := 'refused';
  end;
  perform set_config('t.overspend', v_err || ':' || (select balance::text from public.point_balances where user_id = v_rich), true);
  begin
    insert into public.point_events (user_id, amount, reason) values (v_none, -1, 'pgtap_spend_nothing');
    v_err := 'spent';
  exception when check_violation then v_err := 'refused';
  end;
  perform set_config('t.nothing', v_err, true);
end;
$$;

select is(current_setting('t.after_spend'), '6', 'a debit lowers an existing balance');
select is(current_setting('t.overspend'), 'refused:6', 'spending more than the balance is refused and changes nothing');
select is(current_setting('t.nothing'), 'refused', 'spending with no balance at all is refused');

select * from finish();
rollback;
