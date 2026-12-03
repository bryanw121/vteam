-- Pay to join (#448, #454): every way a payment and a spot could drift apart, against the real
-- functions. Orders arrive through record_payment_matches() exactly as squarespace-sync sends them.
begin;
select plan(25);

create or replace function pg_temp.order_for(p_hold uuid, p_order text, p_cents int default 1200)
returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('holdId', p_hold, 'orderId', p_order, 'lineItemId', p_order || '-1', 'amountCents', p_cents))
$$;

do $$
declare
  v_host uuid := tests.create_user('sync_host');
  v_a uuid := tests.create_user('sync_a');
  v_b uuid := tests.create_user('sync_b');
  v_c uuid := tests.create_user('sync_c');
  v_store uuid; v_store2 uuid;
  g_left uuid; g_tleft uuid; g_late uuid; g_back uuid; g_cancel uuid; g_tcancel uuid; g_full uuid; g_again uuid; g_dup uuid; g_gone uuid;
  v_hold uuid; v_n int; v_err text; v_status text;
  procedure_link text := 'https://example.com/p';
begin
  v_store := public.save_payment_store(v_host, null, 'Sync Store', 'sync.example.com', 'key-one-0000000000000000');
  g_left   := tests.create_event(v_host, now() + interval '3 days');
  g_tleft  := tests.create_event(v_host, now() + interval '3 days', 120, 12, array['Tournament']);
  g_late   := tests.create_event(v_host, now() + interval '3 days');
  g_back   := tests.create_event(v_host, now() + interval '3 days');
  g_cancel := tests.create_event(v_host, now() + interval '3 days');
  g_tcancel:= tests.create_event(v_host, now() + interval '3 days', 120, 12, array['Tournament']);
  g_full   := tests.create_event(v_host, now() + interval '3 days', 120, 1);
  g_again  := tests.create_event(v_host, now() + interval '4 days');
  g_dup    := tests.create_event(v_host, now() + interval '4 days');
  g_gone   := tests.create_event(v_host, now() + interval '5 days');
  insert into public.event_payment_links (event_id, store_id, product_id, product_url, product_title, price_cents)
  select g, v_store, 'p', procedure_link, 'Drop-in', 1200 from unnest(array[g_left, g_tleft, g_late, g_back, g_cancel, g_tcancel, g_full, g_again, g_dup, g_gone]) g;

  -- ── Paid after leaving (open play): no seat, an open play credit ──
  insert into public.event_attendees (event_id, user_id) values (g_left, v_a);
  select id into v_hold from public.event_payment_holds where event_id = g_left and user_id = v_a;
  delete from public.event_attendees where event_id = g_left and user_id = v_a;   -- they leave before paying shows up
  perform set_config('t.left_marked', (select (left_at is not null)::text from public.event_payment_holds where id = v_hold), true);
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-left'), '[]');
  perform set_config('t.left_not_back', (not exists (select 1 from public.event_attendees where event_id = g_left and user_id = v_a))::text, true);
  perform set_config('t.left_credit', (select coalesce(sum(spots), 0)::text from public.payment_credits where user_id = v_a and reason = 'paid_after_leaving'), true);
  perform set_config('t.left_hold_gone', (not exists (select 1 from public.event_payment_holds where id = v_hold))::text, true);
  perform set_config('t.left_told', (exists (select 1 from public.notifications where user_id = v_a and notification_type = 'refund_resolved'))::text, true);

  -- ── Paid after leaving (tournament): a refund request to the organizer, no credit ──
  insert into public.event_attendees (event_id, user_id) values (g_tleft, v_b);
  select id into v_hold from public.event_payment_holds where event_id = g_tleft and user_id = v_b;
  delete from public.event_attendees where event_id = g_tleft and user_id = v_b;
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-tleft', 4000), '[]');
  perform set_config('t.tleft_request', (select count(*)::text from public.payment_refund_requests where user_id = v_b and event_id = g_tleft and tournament and amount_cents = 4000), true);
  perform set_config('t.tleft_no_credit', (not exists (select 1 from public.payment_credits where user_id = v_b))::text, true);

  -- ── Time ran out (released), then paid: still in ("a player who pays always gets in") ──
  insert into public.event_attendees (event_id, user_id) values (g_late, v_c);
  update public.event_payment_holds set expires_at = now() - interval '5 minutes', held_at = now() - interval '20 minutes' where event_id = g_late and user_id = v_c;
  update public.payment_stores set last_synced_at = now() where id = v_store;   -- orders read since it ran out
  perform public.release_expired_payment_holds();
  select id into v_hold from public.event_payment_holds where event_id = g_late and user_id = v_c;
  perform set_config('t.late_released_not_left', (select (released_at is not null and left_at is null)::text from public.event_payment_holds where id = v_hold), true);
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-late'), '[]');
  perform set_config('t.late_in', (select status from public.event_attendees where event_id = g_late and user_id = v_c), true);

  -- ── Left, then joined again before the order showed up: in, no credit ──
  insert into public.event_attendees (event_id, user_id) values (g_back, v_b);
  delete from public.event_attendees where event_id = g_back and user_id = v_b;
  insert into public.event_attendees (event_id, user_id) values (g_back, v_b);
  select id into v_hold from public.event_payment_holds where event_id = g_back and user_id = v_b;
  perform set_config('t.back_cleared', (select (left_at is null)::text from public.event_payment_holds where id = v_hold), true);
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-back'), '[]');
  perform set_config('t.back_in', (select status from public.event_attendees where event_id = g_back and user_id = v_b), true);

  -- ── The same order seen twice counts once ──
  insert into public.event_attendees (event_id, user_id) values (g_dup, v_c);
  select id into v_hold from public.event_payment_holds where event_id = g_dup and user_id = v_c;
  v_n := public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-dup'), '[]');
  v_n := v_n + public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-dup'), '[]');
  perform set_config('t.dup_once', v_n::text, true);
  perform set_config('t.dup_rows', (select count(*)::text from public.payment_order_items where order_id = 'o-dup'), true);

  -- ── Host cancels: paid open play → credit, paid tournament → request, waiting hold released ──
  insert into public.event_attendees (event_id, user_id) values (g_cancel, v_a), (g_cancel, v_c);
  select id into v_hold from public.event_payment_holds where event_id = g_cancel and user_id = v_a;
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-cancel'), '[]');
  insert into public.event_attendees (event_id, user_id) values (g_tcancel, v_c);
  select id into v_hold from public.event_payment_holds where event_id = g_tcancel and user_id = v_c;
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-tcancel', 4000), '[]');
  update public.events set cancelled_at = now() where id in (g_cancel, g_tcancel);
  perform set_config('t.cancel_credit', (select coalesce(sum(spots), 0)::text from public.payment_credits where user_id = v_a and reason = 'cancelled'), true);
  perform set_config('t.cancel_waiting_released', (select (released_at is not null)::text from public.event_payment_holds where event_id = g_cancel and user_id = v_c), true);
  perform set_config('t.tcancel_request', (select count(*)::text from public.payment_refund_requests where user_id = v_c and event_id = g_tcancel), true);
  perform set_config('t.cancel_no_paid_pill', (not exists (select 1 from public.event_payments where event_id in (g_cancel, g_tcancel)))::text, true);

  -- A late order for a cancelled game settles too (credit), it doesn't seat anyone.
  select id into v_hold from public.event_payment_holds where event_id = g_cancel and user_id = v_c;
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-cancel-late'), '[]');
  perform set_config('t.cancel_late_credit', (select coalesce(sum(spots), 0)::text from public.payment_credits where user_id = v_c and reason = 'cancelled'), true);

  -- ── Waitlisted with a credit, moved up: the held spot is paid with the credit ──
  insert into public.event_attendees (event_id, user_id) values (g_full, v_c);           -- takes the one spot (hold)
  insert into public.event_attendees (event_id, user_id) values (g_full, v_a);           -- waitlisted
  perform set_config('t.full_waitlisted', (select status from public.event_attendees where event_id = g_full and user_id = v_a), true);
  delete from public.event_attendees where event_id = g_full and user_id = v_c;
  update public.event_attendees set status = 'attending' where event_id = g_full and user_id = v_a;   -- moved up
  perform tests.as_user(v_a);
  v_status := public.join_with_credit(g_full);
  reset role;
  perform set_config('t.full_paid_with', (select coalesce(paid_with, 'unpaid') from public.event_payment_holds where event_id = g_full and user_id = v_a), true);

  -- ── Two taps spend one credit; leaving twice fails the second time ──
  perform tests.as_user(v_a);
  perform set_config('t.before_taps', (select coalesce(sum(spots), 0)::text from public.payment_credits where user_id = v_a), true);
  v_status := public.join_with_credit(g_again);
  v_status := public.join_with_credit(g_again);       -- the double tap
  perform set_config('t.second_tap', v_status, true);
  perform set_config('t.after_taps', (select coalesce(sum(spots), 0)::text from public.payment_credits where user_id = v_a), true);
  perform public.leave_paid_game(g_again, 'credit');
  begin
    perform public.leave_paid_game(g_again, 'credit');
    v_err := 'left twice';
  exception when others then v_err := sqlerrm;
  end;
  perform set_config('t.leave_twice', v_err, true);
  -- Rejoining after taking credit: a fresh hold, unpaid. They pay (or spend a credit) again.
  insert into public.event_attendees (event_id, user_id) values (g_again, v_a);
  perform set_config('t.rejoin_unpaid', (select (paid_at is null)::text from public.event_payment_holds where event_id = g_again and user_id = v_a), true);
  reset role;

  -- ── Store removed: credits stay, games go free, nothing new links; reconnecting brings it back ──
  perform tests.as_user(v_host);
  perform public.remove_payment_store(v_store);
  begin
    perform public.set_event_payment_link(g_gone, v_store, 'p', null, procedure_link, 'Drop-in', 1200);
    v_err := 'linked';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  perform set_config('t.removed_link', v_err, true);
  perform set_config('t.removed_games_free', (not exists (select 1 from public.event_payment_links where store_id = v_store))::text, true);
  perform set_config('t.removed_credits_kept', (select coalesce(sum(spots), 0)::text from public.payment_credits where store_id = v_store and user_id = v_a), true);
  v_store2 := public.save_payment_store(v_host, null, 'Sync Store', 'SYNC.example.com', 'key-two-0000000000000000');
  perform set_config('t.reconnect_same', (v_store2 = v_store)::text, true);
  perform set_config('t.reconnect_live', (select (removed_at is null and key_secret_id is not null)::text from public.payment_stores where id = v_store), true);
end;
$$;

select is(current_setting('t.left_marked'), 'true', 'leaving with a spot waiting for payment marks the hold as left');
select is(current_setting('t.left_not_back'), 'true', 'a payment that arrives after leaving does not put the player back in');
select is(current_setting('t.left_credit'), '1', 'it becomes one open play credit');
select is(current_setting('t.left_hold_gone') || '/' || current_setting('t.left_told'), 'true/true', 'the hold is closed and the player is told');
select is(current_setting('t.tleft_request'), '1', 'a tournament paid after leaving becomes a refund request for the organizer, for what was paid');
select is(current_setting('t.tleft_no_credit'), 'true', 'and gives no credit');
select is(current_setting('t.late_released_not_left'), 'true', 'a hold that runs out is released, not "left"');
select is(current_setting('t.late_in'), 'attending', 'paying after the time ran out still gets the player in while there is room');
select is(current_setting('t.back_cleared'), 'true', 'joining again clears "left"');
select is(current_setting('t.back_in'), 'attending', 'and the payment seats them as usual');
select is(current_setting('t.dup_once'), '1', 'the same order seen twice marks one payment');
select is(current_setting('t.dup_rows'), '1', 'and is stored once');
select is(current_setting('t.cancel_credit'), '1', 'a cancelled open play game gives each paid player an open play credit');
select is(current_setting('t.cancel_waiting_released'), 'true', 'and releases spots still waiting for payment');
select is(current_setting('t.tcancel_request'), '1', 'a cancelled tournament files a refund request for each paid player');
select is(current_setting('t.cancel_no_paid_pill'), 'true', 'no Paid pills stay on a cancelled game');
select is(current_setting('t.cancel_late_credit'), '1', 'a payment for a game already cancelled becomes a credit too');
select is(current_setting('t.full_waitlisted'), 'waitlisted', 'a full game waitlists the next player');
select is(current_setting('t.full_paid_with'), 'credit', 'moved up with a credit, the held spot is paid with it');
select is(current_setting('t.after_taps')::int, current_setting('t.before_taps')::int - 1, 'two taps on Join with credit spend one credit');
select is(current_setting('t.second_tap'), 'attending', 'and the second tap answers "in", not "no credit"');
select matches(current_setting('t.leave_twice'), 'nothing paid for this game', 'leaving a second time gives nothing more');
select is(current_setting('t.rejoin_unpaid'), 'true', 'rejoining after taking credit starts a fresh, unpaid hold');
select is(current_setting('t.removed_link') || '/' || current_setting('t.removed_games_free') || '/' || current_setting('t.removed_credits_kept'), '42501/true/1',
  'a removed store links nothing, its games go free, and players keep their credits');
select is(current_setting('t.reconnect_same') || '/' || current_setting('t.reconnect_live'), 'true/true', 'connecting the same site again brings the same store back, credits and all');

select * from finish();
rollback;
