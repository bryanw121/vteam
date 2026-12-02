-- Refund credit for Squarespace-paid games (#454): leave early for credit, too late for credit,
-- join with credit, a refund request the host answers, and the waitlist moving up.
begin;
select plan(10);

do $$
declare
  v_host uuid := tests.create_user('credit_host');
  v_player uuid := tests.create_user('credit_player');
  v_wait uuid := tests.create_user('credit_wait');
  v_store uuid;
  v_early uuid;
  v_next uuid;
  v_late uuid;
  v_got int;
  v_status text;
  v_req uuid;
  v_err text;
begin
  insert into public.payment_stores (owner_id, name) values (v_host, 'Test Store') returning id into v_store;
  v_early := tests.create_event(v_host, now() + interval '3 days', 120, 1);
  v_next  := tests.create_event(v_host, now() + interval '5 days', 120, 12);
  v_late  := tests.create_event(v_host, now() + interval '6 hours', 120, 12);
  insert into public.event_payment_links (event_id, store_id, product_id, product_url, product_title, price_cents)
  values (v_early, v_store, 'p1', 'https://example.com/p1', 'Drop-in', 1200),
         (v_next,  v_store, 'p1', 'https://example.com/p1', 'Drop-in', 1200),
         (v_late,  v_store, 'p1', 'https://example.com/p1', 'Drop-in', 1200);

  -- The player paid for the early game (paid 1000 with a discount code); someone waits behind them.
  insert into public.event_attendees (event_id, user_id, status) values (v_early, v_player, 'attending');
  update public.event_payment_holds set paid_at = now(), paid_cents = 1000, paid_with = 'squarespace' where event_id = v_early and user_id = v_player;
  insert into public.event_attendees (event_id, user_id, status) values (v_early, v_wait, 'waitlisted');

  perform tests.as_user(v_player);
  v_got := public.leave_paid_game(v_early, 'credit');
  perform set_config('test.credit_given', v_got::text, true);
  perform set_config('test.balance_after_leave', public.payment_credit_balance(v_store)::text, true);
  reset role;
  perform set_config('test.wait_moved_up', (select status from public.event_attendees where event_id = v_early and user_id = v_wait), true);
  perform set_config('test.left_roster', (not exists (select 1 from public.event_attendees where event_id = v_early and user_id = v_player))::text, true);

  -- 1000 credit is not enough for a 1200 game.
  perform tests.as_user(v_player);
  begin
    perform public.join_with_credit(v_next);
    v_err := 'joined';
  exception when others then v_err := sqlerrm;
  end;
  reset role;
  perform set_config('test.short_credit', v_err, true);

  -- The host tops it up (answering a refund request with credit is the same ledger row).
  insert into public.payment_credits (user_id, store_id, amount_cents, reason) values (v_player, v_store, 200, 'host_credit');
  perform tests.as_user(v_player);
  v_status := public.join_with_credit(v_next);
  perform set_config('test.join_status', v_status, true);
  perform set_config('test.balance_after_join', public.payment_credit_balance(v_store)::text, true);
  reset role;
  perform set_config('test.paid_with', (select paid_with from public.event_payment_holds where event_id = v_next and user_id = v_player), true);

  -- Inside 24 hours: no credit, but a refund request the host can answer.
  insert into public.event_attendees (event_id, user_id, status) values (v_late, v_player, 'attending');
  update public.event_payment_holds set paid_at = now(), paid_cents = 1200 where event_id = v_late and user_id = v_player;
  perform tests.as_user(v_player);
  begin
    perform public.leave_paid_game(v_late, 'credit');
    v_err := 'credited';
  exception when others then v_err := sqlerrm;
  end;
  perform set_config('test.late_credit', v_err, true);
  perform public.leave_paid_game(v_late, 'refund');
  reset role;
  select id into v_req from public.payment_refund_requests where event_id = v_late and user_id = v_player;
  perform set_config('test.req_late', (select late::text from public.payment_refund_requests where id = v_req), true);

  -- The player can't answer their own request; the host can.
  perform tests.as_user(v_player);
  begin
    perform public.resolve_refund_request(v_req, 'credited');
    v_err := 'answered';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  perform set_config('test.player_resolve', v_err, true);
  perform tests.as_user(v_host);
  perform public.resolve_refund_request(v_req, 'refunded');
  reset role;
  perform set_config('test.req_status', (select status from public.payment_refund_requests where id = v_req), true);
end;
$$;

select is(current_setting('test.credit_given'), '1000', 'leaving 3 days out gives back what was paid (1000, not the 1200 price)');
select is(current_setting('test.balance_after_leave'), '1000', 'the credit is on the player''s balance at that store');
select is(current_setting('test.wait_moved_up'), 'attending', 'the oldest waitlisted player moves up');
select is(current_setting('test.left_roster'), 'true', 'the player is off the roster');
select matches(current_setting('test.short_credit'), 'not enough credit', 'join_with_credit refuses when credit is short');
select is(current_setting('test.join_status'), 'attending', 'enough credit joins at once');
select is(current_setting('test.balance_after_join') || '/' || current_setting('test.paid_with'), '0/credit', 'the price is spent and the spot is paid with credit');
select matches(current_setting('test.late_credit'), 'too late for credit', 'inside 24 hours there is no credit');
select is(current_setting('test.req_late') || '/' || current_setting('test.player_resolve'), 'true/42501', 'a late refund request is marked late, and only the host answers it');
select is(current_setting('test.req_status'), 'refunded', 'the host marks it refunded');

select * from finish();
rollback;
