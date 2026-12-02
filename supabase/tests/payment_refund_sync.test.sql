-- Refunds made in Squarespace reach vteam (#454): record_payment_refunds() as squarespace-sync
-- calls it, against the real join, pay, leave and request functions.
begin;
select plan(17);

create or replace function pg_temp.order_for(p_hold uuid, p_order text, p_cents int default 1200)
returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('holdId', p_hold, 'orderId', p_order, 'lineItemId', p_order || '-1', 'amountCents', p_cents))
$$;
create or replace function pg_temp.refund(p_order text, p_cents int default 1200)
returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('orderId', p_order, 'refundedCents', p_cents)) $$;

do $$
declare
  v_host uuid := tests.create_user('rs_host');
  v_a uuid := tests.create_user('rs_a');
  v_b uuid := tests.create_user('rs_b');
  v_c uuid := tests.create_user('rs_c');
  v_d uuid := tests.create_user('rs_d');
  v_store uuid; v_gone uuid;
  g_in uuid; g_req uuid; g_credit uuid; g_spent uuid; g_next uuid;
  v_hold uuid; v_n int; v_err text; v_work jsonb;
begin
  v_store := public.save_payment_store(v_host, null, 'Refund Store', 'refund.example.com', 'key-refund-000000000000');
  g_in     := tests.create_event(v_host, now() + interval '3 days');
  g_req    := tests.create_event(v_host, now() + interval '6 hours');
  g_credit := tests.create_event(v_host, now() + interval '3 days');
  g_spent  := tests.create_event(v_host, now() + interval '3 days');
  g_next   := tests.create_event(v_host, now() + interval '5 days');
  insert into public.event_payment_links (event_id, store_id, product_id, product_url, product_title, price_cents)
  select g, v_store, 'p', 'https://example.com/p', 'Drop-in', 1200 from unnest(array[g_in, g_req, g_credit, g_spent, g_next]) g;

  -- Paid and still in, then the host refunds in Squarespace: stays in, marked Refunded.
  insert into public.event_attendees (event_id, user_id) values (g_in, v_a);
  select id into v_hold from public.event_payment_holds where event_id = g_in and user_id = v_a;
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-in'), '[]');
  perform set_config('t.item_traced', (select (user_id = v_a and event_id = g_in)::text from public.payment_order_items where order_id = 'o-in'), true);
  v_n := public.record_payment_refunds(v_store, pg_temp.refund('o-in'));
  perform set_config('t.in_n', v_n::text, true);
  perform set_config('t.in_still', (select status from public.event_attendees where event_id = g_in and user_id = v_a), true);
  perform set_config('t.in_marked', (select (refunded_at is not null)::text from public.event_payments where event_id = g_in and user_id = v_a), true);
  perform set_config('t.in_told', (select count(*)::text from public.notifications where user_id = v_a and notification_type = 'refund_resolved'), true);
  -- The same refund seen on the next check does nothing again.
  perform set_config('t.again_n', public.record_payment_refunds(v_store, pg_temp.refund('o-in'))::text, true);
  perform set_config('t.again_told', (select count(*)::text from public.notifications where user_id = v_a and notification_type = 'refund_resolved'), true);

  -- Asked for money back inside 24 hours; the host refunds in Squarespace without tapping Refunded.
  insert into public.event_attendees (event_id, user_id) values (g_req, v_b);
  select id into v_hold from public.event_payment_holds where event_id = g_req and user_id = v_b;
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-req'), '[]');
  perform tests.as_user(v_b);
  perform public.leave_paid_game(g_req, 'refund');
  reset role;
  perform public.record_payment_refunds(v_store, pg_temp.refund('o-req'));
  perform set_config('t.req_status', (select status || ':' || (resolved_at is not null)::text from public.payment_refund_requests where event_id = g_req and user_id = v_b), true);

  -- Left early for an open play credit, then refunded the money too: the credit goes.
  insert into public.event_attendees (event_id, user_id) values (g_credit, v_c);
  select id into v_hold from public.event_payment_holds where event_id = g_credit and user_id = v_c;
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-credit'), '[]');
  perform tests.as_user(v_c);
  perform public.leave_paid_game(g_credit, 'credit');
  reset role;
  perform public.record_payment_refunds(v_store, pg_temp.refund('o-credit'));
  perform set_config('t.credit_left', (select coalesce(sum(spots), 0)::text from public.payment_credits where user_id = v_c and store_id = v_store), true);

  -- Same, but the credit was already spent on another game: nothing to take back, never below zero.
  insert into public.event_attendees (event_id, user_id) values (g_spent, v_d);
  select id into v_hold from public.event_payment_holds where event_id = g_spent and user_id = v_d;
  perform public.record_payment_matches(v_store, pg_temp.order_for(v_hold, 'o-spent'), '[]');
  perform tests.as_user(v_d);
  perform public.leave_paid_game(g_spent, 'credit');
  perform public.join_with_credit(g_next);
  reset role;
  perform public.record_payment_refunds(v_store, pg_temp.refund('o-spent'));
  perform set_config('t.spent_balance', (select coalesce(sum(spots), 0)::text from public.payment_credits where user_id = v_d and store_id = v_store), true);
  perform set_config('t.spent_still_in', (select status from public.event_attendees where event_id = g_next and user_id = v_d), true);

  -- Orders vteam never matched, and zero refunds, are ignored.
  perform set_config('t.unknown_n', public.record_payment_refunds(v_store,
    pg_temp.refund('o-nobody') || pg_temp.refund('o-in', 0))::text, true);

  -- Players can't report refunds themselves.
  v_work := pg_temp.refund('o-in');
  perform tests.as_user(v_a);
  begin
    perform public.record_payment_refunds(v_store, v_work);
    v_err := 'ran';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  perform set_config('t.client', v_err, true);

  -- The timer looks for refunds only at stores whose key can read them, and never at removed ones.
  perform public.set_payment_store_refunds(v_store, true);
  update public.payment_stores set refunds_checked_at = null where id = v_store;
  v_work := public.payment_sync_work(null);
  perform set_config('t.work_refunds', (select (count(*) filter (where w->>'refundsSince' is not null))::text
                                          from jsonb_array_elements(v_work) w where w->>'storeId' = v_store::text), true);
  v_gone := public.save_payment_store(v_host, null, 'Gone Store', 'gone.example.com', 'key-gone-0000000000000000');
  perform public.set_payment_store_refunds(v_gone, true);
  update public.payment_stores set removed_at = now() where id = v_gone;
  v_work := public.payment_sync_work(null);
  perform set_config('t.work_gone', (select count(*)::text from jsonb_array_elements(v_work) w where w->>'storeId' = v_gone::text), true);
  -- Admin metrics: who asked, what it came to, who refunded. Admins only.
  perform tests.as_user(v_a);
  begin
    perform public.admin_refund_metrics(now() - interval '1 day', now() + interval '1 day');
    v_err := 'ran';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  perform set_config('t.metrics_refused', v_err, true);
  insert into public.app_admins (user_id) values (v_host) on conflict do nothing;
  perform tests.as_user(v_host);
  v_work := public.admin_refund_metrics(now() - interval '1 day', now() + interval '1 day');
  reset role;
  perform set_config('t.metrics', concat_ws(',', v_work->>'asks', v_work->>'money_asks', v_work->>'credit_leaves',
    v_work->>'refunded', v_work->>'refunded_cents', v_work->>'refunded_in_squarespace'), true);
  perform set_config('t.metrics_top', (v_work->'top_refunders'->0->>'user_id') || ':' || (v_work->'top_refunders'->0->>'refunds'), true);
  perform set_config('t.host', v_host::text, true);
end;
$$;

select is(current_setting('t.item_traced'), 'true', 'a matched order remembers the player and the game');
select is(current_setting('t.in_n'), '1', 'a Squarespace refund on a matched order is recorded');
select is(current_setting('t.in_still'), 'attending', 'a refunded player still in the game stays in');
select is(current_setting('t.in_marked'), 'true', 'and People shows them as Refunded');
select is(current_setting('t.in_told'), '1', 'the player is told once');
select is(current_setting('t.again_n'), '0', 'the same refund seen again does nothing');
select is(current_setting('t.again_told'), '1', 'and tells nobody again');
select is(current_setting('t.req_status'), 'refunded:true', 'an open refund request closes as Refunded on its own');
select is(current_setting('t.credit_left'), '0', 'money back after an open play credit takes the credit back');
select is(current_setting('t.spent_balance'), '0', 'a credit already spent is not taken twice (never below zero)');
select is(current_setting('t.spent_still_in'), 'attending', 'and the game it paid for keeps them');
select is(current_setting('t.unknown_n'), '0', 'orders vteam never matched, and zero refunds, are ignored');
select is(current_setting('t.client'), '42501', 'players cannot report refunds');
select ok(current_setting('t.work_refunds') = '1' and current_setting('t.work_gone') = '0',
          'refund checks run for stores that can read them, never for removed stores');

select is(current_setting('t.metrics_refused'), '42501', 'refund metrics are for admins only');
select is(current_setting('t.metrics'), '3,1,2,4,4800,4', 'asks (one money, two credit leaves) and four refunds seen in Squarespace, $48');
select is(current_setting('t.metrics_top'), current_setting('t.host') || ':4', 'the host who refunded is listed with their count');

select * from finish();
rollback;
