-- Pay to join: nobody gets a seat without joining in vteam (Dec 8 2026). A store's everyday
-- product (Vex's Individual Day Pass) was linked to a test game, and the sync seated two real buyers
-- who never opened vteam, because their emails were vteam accounts and the product had one
-- upcoming game. Worst case a game fills with people who never registered. Orders nobody joined for
-- are only listed for the host now, and the hold guard makes any other way of doing it fail.
begin;
select plan(11);

create or replace function pg_temp.no_hold(p_order text, p_email text, p_product text)
returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('orderId', p_order, 'orderNumber', '6' || right(p_order, 3), 'lineItemId', p_order || '-1',
    'email', p_email, 'amountCents', 1200, 'productId', p_product, 'reason', 'no-hold'))
$$;

do $$
declare
  v_host uuid := tests.create_user('jr_host');
  v_buyer uuid := tests.create_user('jr_buyer');
  v_left uuid := tests.create_user('jr_left');
  v_a uuid := tests.create_user('jr_a');
  v_b uuid := tests.create_user('jr_b');
  v_store uuid; g uuid; g_full uuid; v_product text; v_full_product text; v_email text; v_hold uuid; v_state text;
begin
  v_store := public.save_payment_store(v_host, null, 'Join Required Store', 'joinrequired.example.com', 'key-join-required-00000000');
  g := tests.paid_game(v_host, v_store, now() + interval '1 day');            -- the only game on its product
  g_full := tests.paid_game(v_host, v_store, now() + interval '2 days', 1200, 2);
  select product_id into v_product from public.event_payment_links where event_id = g;
  select product_id into v_full_product from public.event_payment_links where event_id = g_full;
  select email into v_email from auth.users where id = v_buyer;

  -- ── A vteam player buys the product on Squarespace without joining: listed, never seated ──
  perform public.record_payment_matches(v_store, '[]', pg_temp.no_hold('jr-001', v_email, v_product));
  perform set_config('t.buyer_out', (not exists (select 1 from public.event_attendees where event_id = g and user_id = v_buyer))::text, true);
  perform set_config('t.buyer_no_hold', (not exists (select 1 from public.event_payment_holds where event_id = g and user_id = v_buyer))::text, true);
  perform set_config('t.buyer_listed', (select status || ':' || coalesce(reason, '') || ':' || (user_id is null)::text
    from public.payment_order_items where order_id = 'jr-001'), true);

  -- ── A player who joined and left, then buys on Squarespace: stays out ──
  insert into public.event_attendees (event_id, user_id) values (g, v_left);
  delete from public.event_attendees where event_id = g and user_id = v_left;
  select email into v_email from auth.users where id = v_left;
  perform public.record_payment_matches(v_store, '[]', pg_temp.no_hold('jr-002', v_email, v_product));
  perform set_config('t.left_out', (not exists (select 1 from public.event_attendees where event_id = g and user_id = v_left))::text, true);

  -- ── Guard: a hold can't be made already paid by anyone but the player redeeming a credit ──
  begin
    insert into public.event_payment_holds (event_id, user_id, held_at, expires_at, paid_at, paid_with)
    values (g, v_buyer, now(), now(), now(), 'squarespace');
    v_state := 'inserted';
  exception when others then v_state := sqlstate;
  end;
  perform set_config('t.paid_insert', v_state, true);

  begin
    insert into public.event_payment_holds (event_id, user_id, held_at, expires_at, paid_at, paid_with)
    values (g, v_buyer, now(), now(), now(), 'credit');   -- a credit, but not in the player's own request
    v_state := 'inserted';
  exception when others then v_state := sqlstate;
  end;
  perform set_config('t.credit_insert', v_state, true);

  -- ── …while the player's own credit redemption still can (join_with_credit runs as them) ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer::text, 'role', 'authenticated')::text, true);
  begin
    insert into public.event_payment_holds (event_id, user_id, held_at, expires_at, paid_at, paid_with)
    values (g, v_buyer, now(), now(), now(), 'credit');
    v_state := 'inserted';
  exception when others then v_state := sqlstate;
  end;
  perform set_config('t.credit_own', v_state, true);
  perform set_config('request.jwt.claims', '', true);
  delete from public.event_payment_holds where event_id = g and user_id = v_buyer;

  -- ── Guard: paying never brings back a player who left ──
  begin
    update public.event_payment_holds set paid_at = now(), paid_with = 'squarespace', left_at = null
     where event_id = g and user_id = v_left;
    v_state := 'updated';
  exception when others then v_state := sqlstate;
  end;
  perform set_config('t.left_revived', v_state, true);

  -- ── Joining in vteam and paying still works ──
  perform tests.join_and_pay(g, v_a, 'jr-003');
  perform set_config('t.joined_in', (select status from public.event_attendees where event_id = g and user_id = v_a), true);

  -- ── A game at its limit: buyers who didn't join never push it over ──
  perform tests.join_and_pay(g_full, v_a, 'jr-004');
  perform tests.join_and_pay(g_full, v_b, 'jr-005');
  select email into v_email from auth.users where id = v_buyer;
  perform public.record_payment_matches(v_store, '[]', pg_temp.no_hold('jr-006', v_email, v_full_product));
  perform set_config('t.full_count', (select count(*)::text from public.event_attendees where event_id = g_full and status = 'attending'), true);
  perform set_config('t.full_waitlist', (select count(*)::text from public.event_attendees where event_id = g_full and status <> 'attending'), true);
end;
$$;

select is(current_setting('t.buyer_out'), 'true', 'a vteam player who paid on Squarespace without joining is not seated');
select is(current_setting('t.buyer_no_hold'), 'true', 'and gets no payment hold');
select is(current_setting('t.buyer_listed'), 'unmatched:no-hold:true', 'the order is listed for the host, tied to nobody');
select is(current_setting('t.left_out'), 'true', 'a player who left is not brought back by a Squarespace order');
select is(current_setting('t.paid_insert'), '42501', 'a hold cannot be created already paid');
select is(current_setting('t.credit_insert'), '42501', 'a paid credit hold needs the player''s own request');
select is(current_setting('t.credit_own'), 'inserted', 'a player redeeming their own credit still gets a paid hold');
select is(current_setting('t.left_revived'), '42501', 'paying cannot bring back a hold its player left');
select is(current_setting('t.joined_in'), 'attending', 'joining in vteam and paying still seats the player');
select is(current_setting('t.full_count'), '2', 'a full game stays at its limit');
select is(current_setting('t.full_waitlist'), '0', 'and nobody who did not join is waitlisted either');

select * from finish();
rollback;
