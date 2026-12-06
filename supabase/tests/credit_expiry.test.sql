-- Open play credits expire a year after they're given (Dec 5 2026), with reminders at 30 and 7
-- days, and the host sees every open credit at their store. One source: the ledger. A −1 always
-- uses up the credit that expires first, and the host's total is the sum of the players' balances.
begin;
select plan(16);

do $$
declare
  v_host uuid := tests.create_user('cx_host');
  v_amy uuid := tests.create_user('cx_amy');
  v_bo uuid := tests.create_user('cx_bo');
  v_cy uuid := tests.create_user('cx_cy');
  v_store uuid;
  g1 uuid; g2 uuid; g3 uuid; g_next uuid;
  v_first uuid; v_second uuid;
  v_err text;
  v_host_view jsonb;
begin
  insert into public.payment_stores (owner_id, name) values (v_host, 'Alex Volleyball') returning id into v_store;
  g1 := tests.paid_game(v_host, v_store, now() + interval '3 days', 1200, 12);
  g2 := tests.paid_game(v_host, v_store, now() + interval '4 days', 1200, 12);
  g3 := tests.paid_game(v_host, v_store, now() + interval '5 days', 1200, 12);

  -- Amy pays $12 for two games and leaves both early: two credits.
  perform tests.join_and_pay(g1, v_amy, 'cx-1', 1200);
  perform tests.join_and_pay(g2, v_amy, 'cx-2', 1200);
  perform tests.as_user(v_amy);
  perform public.leave_paid_game(g1, 'credit');
  perform public.leave_paid_game(g2, 'credit');
  reset role;
  select id into v_first from public.payment_credits where user_id = v_amy and event_id = g1 and spots = 1;
  select id into v_second from public.payment_credits where user_id = v_amy and event_id = g2 and spots = 1;
  perform set_config('t.lifetime', ((select expires_at - created_at from public.payment_credits where id = v_first) = interval '1 year')::text, true);
  perform set_config('t.value', (select value_cents::text from public.payment_credits where id = v_first), true);

  -- Bo has two credits too (the host gave them).
  insert into public.payment_credits (user_id, store_id, spots, reason, event_id) values
    (v_bo, v_store, 1, 'host_credit', g1), (v_bo, v_store, 1, 'host_credit', g2);

  -- The host raises the price: a credit still covers a spot, and keeps what was paid.
  update public.event_payment_links set price_cents = 1500 where store_id = v_store;
  perform set_config('t.value_after', (select value_cents::text from public.payment_credits where id = v_first), true);

  -- The second credit expires first (made older by hand): using one takes that one.
  update public.payment_credits set expires_at = now() + interval '20 days' where id = v_second;
  perform tests.as_user(v_amy);
  perform public.join_with_credit(g3);
  reset role;
  perform set_config('t.used_soonest', ((select earned_id from public.payment_credits where user_id = v_amy and reason = 'used') = v_second)::text, true);

  -- Host's view = players' balances = the ledger's sum, one source.
  perform tests.as_user(v_host);
  v_host_view := public.store_open_credits(v_store);
  reset role;
  perform set_config('t.host_total', (select sum((p->>'credits')::int)::text from jsonb_array_elements(v_host_view->'players') p), true);
  perform set_config('t.host_price', v_host_view->>'price_cents', true);
  perform tests.as_user(v_amy);
  perform set_config('t.amy_sees', (select spots::text from public.my_payment_credits() where store_id = v_store), true);
  reset role;
  perform set_config('t.amy_in_host', (select p->>'credits' from jsonb_array_elements(v_host_view->'players') p where (p->>'user_id')::uuid = v_amy), true);
  perform set_config('t.ledger_sum', (select sum(spots)::text from public.payment_credits where store_id = v_store), true);
  perform set_config('t.open_rows', (select count(*)::text from public.payment_credits_open where store_id = v_store), true);
  perform set_config('t.host_value', (select sum((p->>'value_cents')::int)::text from jsonb_array_elements(v_host_view->'players') p), true);

  -- Nobody else reads the store's credits.
  perform tests.as_user(v_cy);
  begin perform public.store_open_credits(v_store); v_err := 'none'; exception when others then v_err := sqlstate; end;
  reset role;
  perform set_config('t.stranger', v_err, true);

  -- Reminders: 30 days out, once; 7 days out, once more.
  update public.payment_credits set expires_at = now() + interval '25 days' where id = v_first;
  perform public.expire_payment_credits();
  perform public.expire_payment_credits();
  perform set_config('t.remind_30', (select count(*)::text from public.notifications where user_id = v_amy and notification_type = 'credit_expiring'), true);
  update public.payment_credits set expires_at = now() + interval '5 days' where id = v_first;
  perform public.expire_payment_credits();
  perform set_config('t.remind_7', (select count(*)::text from public.notifications where user_id = v_amy and notification_type = 'credit_expiring' and title like '%this week'), true);

  -- Expiry: the credit is used up by an 'expired' row and Amy is told.
  update public.payment_credits set expires_at = now() - interval '1 minute' where id = v_first;
  perform public.expire_payment_credits();
  perform set_config('t.amy_after', (select coalesce(sum(spots), 0)::text from public.payment_credits where user_id = v_amy and store_id = v_store), true);
  perform set_config('t.expired_row', (exists (select 1 from public.payment_credits where earned_id = v_first and reason = 'expired'))::text, true);
  perform set_config('t.expired_told', (exists (select 1 from public.notifications where user_id = v_amy and notification_type = 'credit_expired'))::text, true);

  -- With nothing open, a −1 is refused rather than going negative.
  begin
    insert into public.payment_credits (user_id, store_id, spots, reason) values (v_amy, v_store, -1, 'used');
    v_err := 'none';
  exception when others then v_err := sqlstate; end;
  perform set_config('t.no_negative', v_err, true);
end;
$$;

select is(current_setting('t.lifetime'), 'true', 'a credit lasts a year from when it was given');
select is(current_setting('t.value'), '1200', 'a credit keeps what was paid for the spot');
select is(current_setting('t.value_after'), '1200', 'a price change doesn''t change what a credit was paid with');
select is(current_setting('t.used_soonest'), 'true', 'using a credit takes the one that expires first');
select is(current_setting('t.host_total'), '3', 'the host sees every open credit at their store');
select is(current_setting('t.host_total'), current_setting('t.ledger_sum'), 'the host''s total is the ledger''s sum');
select is(current_setting('t.open_rows'), current_setting('t.ledger_sum'), 'open credits and the ledger''s sum are the same number');
select is(current_setting('t.amy_sees'), current_setting('t.amy_in_host'), 'a player and the host see the same balance');
select is(current_setting('t.host_price'), '1500', 'the host''s list prices credits at the next game''s price');
select is(current_setting('t.host_value'), '3600', 'and also says what they were paid with');
select is(current_setting('t.stranger'), '42501', 'nobody else reads a store''s credits');
select is(current_setting('t.remind_30'), '1', 'a month before, one reminder');
select is(current_setting('t.remind_7'), '1', 'a week before, one more');
select is(current_setting('t.amy_after'), '0', 'an expired credit is gone from the balance');
select ok(current_setting('t.expired_row')::boolean and current_setting('t.expired_told')::boolean, 'an ''expired'' row uses it up, and the player is told');
select is(current_setting('t.no_negative'), '22023', 'a credit can''t be used twice');

select * from finish();
rollback;
