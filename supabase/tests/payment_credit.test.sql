-- Refund credit for Squarespace-paid games (#454): an open play credit is one spot at a store,
-- not an amount. Leave early for a credit, use it on a pricier open play game, never on a
-- tournament (refunds there go through the organizer), too late for credit, and a refund request
-- the host answers with a credit.
begin;
select plan(12);

do $$
declare
  v_host uuid := tests.create_user('credit_host');
  v_player uuid := tests.create_user('credit_player');
  v_wait uuid := tests.create_user('credit_wait');
  v_store uuid;
  v_early uuid;
  v_pricier uuid;
  v_tourney uuid;
  v_late uuid;
  v_got int;
  v_status text;
  v_req uuid;
  v_err text;
begin
  insert into public.payment_stores (owner_id, name) values (v_host, 'Test Store') returning id into v_store;
  v_early   := tests.create_event(v_host, now() + interval '3 days', 120, 1);
  v_pricier := tests.create_event(v_host, now() + interval '5 days', 120, 12);
  v_tourney := tests.create_event(v_host, now() + interval '6 days', 120, 12, array['Tournament']);
  v_late    := tests.create_event(v_host, now() + interval '6 hours', 120, 12);
  insert into public.event_payment_links (event_id, store_id, product_id, product_url, product_title, price_cents)
  values (v_early,   v_store, 'p1', 'https://example.com/p1', 'Drop-in', 1200),
         (v_pricier, v_store, 'p2', 'https://example.com/p2', 'Drop-in (new price)', 1500),
         (v_tourney, v_store, 'p3', 'https://example.com/p3', 'Tournament', 4000),
         (v_late,    v_store, 'p1', 'https://example.com/p1', 'Drop-in', 1200);

  -- The player paid for the early open play game; someone waits behind them.
  insert into public.event_attendees (event_id, user_id, status) values (v_early, v_player, 'attending');
  update public.event_payment_holds set paid_at = now(), paid_cents = 1200, paid_with = 'squarespace' where event_id = v_early and user_id = v_player;
  insert into public.event_attendees (event_id, user_id, status) values (v_early, v_wait, 'waitlisted');

  perform tests.as_user(v_player);
  v_got := public.leave_paid_game(v_early, 'credit');
  perform set_config('test.got', v_got::text, true);
  perform set_config('test.for_pricier', public.my_credit_for_event(v_pricier)::text, true);
  perform set_config('test.for_tourney', public.my_credit_for_event(v_tourney)::text, true);
  reset role;
  perform set_config('test.wait_moved_up', (select status from public.event_attendees where event_id = v_early and user_id = v_wait), true);

  -- A paid tournament player leaving a week out gets no credit: the organizer decides.
  insert into public.event_attendees (event_id, user_id, status) values (v_tourney, v_wait, 'attending');
  update public.event_payment_holds set paid_at = now(), paid_cents = 4000 where event_id = v_tourney and user_id = v_wait;
  perform tests.as_user(v_wait);
  begin
    perform public.leave_paid_game(v_tourney, 'credit');
    v_err := 'credited';
  exception when others then v_err := sqlerrm;
  end;
  reset role;
  perform set_config('test.tourney_credit', v_err, true);

  -- An open play credit doesn't pay for a tournament.
  perform tests.as_user(v_player);
  begin
    perform public.join_with_credit(v_tourney);
    v_err := 'joined';
  exception when others then v_err := sqlerrm;
  end;
  perform set_config('test.wrong_kind', v_err, true);

  -- It does pay for an open play game that now costs more: nothing extra to pay.
  v_status := public.join_with_credit(v_pricier);
  perform set_config('test.join_status', v_status, true);
  perform set_config('test.left_after_join', public.my_credit_for_event(v_pricier)::text, true);
  reset role;
  perform set_config('test.paid_with', (select paid_with from public.event_payment_holds where event_id = v_pricier and user_id = v_player), true);

  -- Inside 24 hours: no credit, but a refund request the host can answer with a credit.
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

  perform tests.as_user(v_player);
  begin
    perform public.resolve_refund_request(v_req, 'credited');
    v_err := 'answered';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  perform set_config('test.player_resolve', v_err, true);
  perform tests.as_user(v_host);
  perform public.resolve_refund_request(v_req, 'credited');
  reset role;
  perform tests.as_user(v_player);
  perform set_config('test.after_host_credit', (select string_agg(spots::text, ',') from public.my_payment_credits()), true);
  reset role;
end;
$$;

select is(current_setting('test.got'), '1', 'leaving an open play game 3 days out gives an open play credit');
select is(current_setting('test.for_pricier'), '1', 'the credit counts for another open play game at the store, at a higher price');
select is(current_setting('test.for_tourney'), '0', 'and not for a tournament');
select is(current_setting('test.wait_moved_up'), 'attending', 'the oldest waitlisted player moves up');
select matches(current_setting('test.tourney_credit'), 'tournament refunds go through the organizer', 'a tournament gives no credit, even a week out');
select matches(current_setting('test.wrong_kind'), 'no credit for this game', 'join_with_credit refuses a tournament with an open play credit');
select is(current_setting('test.join_status'), 'attending', 'the credit joins the pricier open play game at once');
select is(current_setting('test.left_after_join'), '0', 'one credit, one spot');
select is(current_setting('test.paid_with'), 'credit', 'the spot is marked paid with credit');
select matches(current_setting('test.late_credit'), 'too late for credit', 'inside 24 hours there is no credit');
select is(current_setting('test.player_resolve'), '42501', 'only the host answers a refund request');
select is(current_setting('test.after_host_credit'), '1', 'the host''s answer gives one open play credit');

select * from finish();
rollback;
