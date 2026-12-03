-- Pay to join: a game never goes over its limit (Dec 3 2026). A payment that comes through after
-- the game filled is refunded (a request to the host), never a seat over the limit or a waitlist
-- spot; a hold is released only after the store's orders were read since it ran out.
begin;
select plan(9);

create or replace function pg_temp.order_for(p_hold uuid, p_order text)
returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('holdId', p_hold, 'orderId', p_order, 'lineItemId', p_order || '-1', 'amountCents', 1200))
$$;

do $$
declare
  v_host uuid := tests.create_user('hs_host');
  v_a uuid := tests.create_user('hs_a');
  v_b uuid := tests.create_user('hs_b');
  v_c uuid := tests.create_user('hs_c');
  v_store uuid; g_one uuid; g_wait uuid; v_hold uuid;
begin
  v_store := public.save_payment_store(v_host, null, 'Hard Stop Store', 'hardstop.example.com', 'key-hard-stop-000000000000');
  g_one  := tests.create_event(v_host, now() + interval '3 days', 120, 1);
  g_wait := tests.create_event(v_host, now() + interval '3 days', 120, 4);
  insert into public.event_payment_links (event_id, store_id, product_id, product_url, product_title, price_cents)
  select g, v_store, 'p', 'https://example.com/p', 'Drop-in', 1200 from unnest(array[g_one, g_wait]) g;

  -- ── A's time runs out, the spot goes to B, then A's payment comes through: refunded, not in ──
  insert into public.event_attendees (event_id, user_id) values (g_one, v_a);   -- the one spot, held
  insert into public.event_attendees (event_id, user_id) values (g_one, v_b);   -- waitlisted
  update public.event_payment_holds set expires_at = now() - interval '5 minutes', held_at = now() - interval '20 minutes'
   where event_id = g_one and user_id = v_a;
  update public.payment_stores set last_synced_at = now() where id = v_store;
  perform public.release_expired_payment_holds();
  perform set_config('t.b_moved_up', (select status from public.event_attendees where event_id = g_one and user_id = v_b), true);
  select id into v_hold from public.event_payment_holds where event_id = g_one and user_id = v_a;
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'hs-late'), '[]');
  perform set_config('t.a_not_in', (not exists (select 1 from public.event_attendees where event_id = g_one and user_id = v_a))::text, true);
  perform set_config('t.one_in', (select count(*)::text from public.event_attendees where event_id = g_one and status = 'attending'), true);
  perform set_config('t.a_refund', (select count(*)::text from public.payment_refund_requests where event_id = g_one and user_id = v_a and amount_cents = 1200 and not tournament), true);
  perform set_config('t.a_no_credit', (not exists (select 1 from public.payment_credits where user_id = v_a))::text, true);
  perform set_config('t.a_told', (exists (select 1 from public.notifications where user_id = v_a and notification_type = 'refund_resolved' and title like '%filled first'))::text, true);
  perform set_config('t.host_told', (exists (select 1 from public.notifications where user_id = v_host and notification_type = 'refund_request' and body like '%paid after it filled%'))::text, true);

  -- ── B pays inside their own time: stays in (the game is at its limit, and that's B) ──
  select id into v_hold from public.event_payment_holds where event_id = g_one and user_id = v_b;
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'hs-b'), '[]');
  perform set_config('t.b_paid_in', (select status from public.event_attendees where event_id = g_one and user_id = v_b), true);

  -- ── A hold isn't released until the store's orders were read after it ran out ──
  insert into public.event_attendees (event_id, user_id) values (g_wait, v_c);
  update public.event_payment_holds set expires_at = now() - interval '5 minutes', held_at = now() - interval '20 minutes'
   where event_id = g_wait and user_id = v_c;
  update public.payment_stores set last_synced_at = now() - interval '10 minutes' where id = v_store;   -- last read before it ran out
  perform public.release_expired_payment_holds();
  perform set_config('t.c_kept', (select status from public.event_attendees where event_id = g_wait and user_id = v_c), true);
  update public.payment_stores set last_synced_at = now() where id = v_store;
  perform public.release_expired_payment_holds();
  perform set_config('t.c_released', (not exists (select 1 from public.event_attendees where event_id = g_wait and user_id = v_c))::text, true);
end;
$$;

select is(current_setting('t.b_moved_up'), 'attending', 'a released spot goes to the waitlist');
select is(current_setting('t.a_not_in'), 'true', 'paying after the spot went does not seat the player');
select is(current_setting('t.one_in'), '1', 'the game stays at its limit');
select is(current_setting('t.a_refund'), '1', 'the late payment becomes a refund request for the host');
select is(current_setting('t.a_no_credit') || '/' || current_setting('t.a_told'), 'true/true', 'no credit, and the player is told the host will refund them');
select is(current_setting('t.host_told'), 'true', 'the host is told to refund on Squarespace');
select is(current_setting('t.b_paid_in'), 'attending', 'a player who pays inside their time stays in');
select is(current_setting('t.c_kept'), 'attending', 'a run-out hold waits for an order read before it is released');
select is(current_setting('t.c_released'), 'true', 'and is released once the orders were read');

select * from finish();
rollback;
