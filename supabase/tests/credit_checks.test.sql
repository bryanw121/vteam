-- Credits checked against payments every day (Dec 22 2026). Everything vteam does itself must pass:
-- leaving early, a team pass, a credit spent and given back, a cancelled game, a refund, a free
-- credit. Then each way it could go wrong is made by hand and must be found, and reach the alerts.
begin;
select plan(24);

do $$
declare
  v_host uuid := tests.create_user('cc_host');
  v_amy uuid := tests.create_user('cc_amy');
  v_bo uuid := tests.create_user('cc_bo');
  v_cy uuid := tests.create_user('cc_cy');
  v_dee uuid := tests.create_user('cc_dee');
  v_store uuid; g1 uuid; g2 uuid; g3 uuid; g_team uuid; g_off uuid; v_id uuid; v_today date := (now() at time zone 'UTC')::date;
  v_found text[];
begin
  insert into public.payment_stores (owner_id, name) values (v_host, 'CC Store') returning id into v_store;
  g1 := tests.paid_game(v_host, v_store, now() + interval '3 days');
  g2 := tests.paid_game(v_host, v_store, now() + interval '4 days');
  g3 := tests.paid_game(v_host, v_store, now() + interval '5 days');
  g_team := tests.paid_game(v_host, v_store, now() + interval '6 days');
  g_off := tests.paid_game(v_host, v_store, now() + interval '7 days');

  -- Amy pays, leaves early (credit), spends it on another game, leaves that one early too (credit back).
  perform tests.join_and_pay(g1, v_amy, 'cc-1');
  perform tests.as_user(v_amy);
  perform public.leave_paid_game(g1, 'credit');
  perform public.join_with_credit(g2);
  perform public.leave_paid_game(g2, 'credit');
  reset role;

  -- Bo buys a team pass for 4 and leaves early: 4 credits from one payment.
  insert into public.event_team_passes (event_id, store_id, product_id, product_url, product_title, price_cents, spots)
  values (g_team, v_store, 'p-team', 'https://example.com/t', 'Team', 4000, 4);
  perform tests.as_user(v_bo);
  perform public.join_with_team_pass(g_team, '{}');
  reset role;
  perform tests.join_and_pay(g_team, v_bo, 'cc-2', 4000);
  perform set_config('t.item_spots', (select spots::text from public.payment_order_items where order_id = 'cc-2'), true);
  perform tests.as_user(v_bo);
  perform public.leave_paid_game(g_team, 'credit');
  reset role;

  -- Cy pays and the host calls the game off; Dee pays, leaves and is refunded in Squarespace.
  perform tests.join_and_pay(g_off, v_cy, 'cc-3');
  perform tests.as_user(v_host);
  perform public.cancel_event(g_off);
  reset role;
  perform tests.join_and_pay(g3, v_dee, 'cc-4');
  perform tests.as_user(v_dee);
  perform public.leave_paid_game(g3, 'credit');
  reset role;
  perform tests.refund_in_squarespace(v_store, 'cc-4');

  -- The host gives Dee a free one.
  insert into public.payment_credits (user_id, store_id, spots, reason, event_id, given_by) values (v_dee, v_store, 1, 'free', g3, v_host) returning id into v_id;
  perform set_config('t.free_value', (select value_cents::text from public.payment_credits where id = v_id), true);

  perform set_config('t.clean', (select count(*)::text from public.credit_problems(v_store)), true);

  -- Today's row adds up.
  perform public.record_credit_day(v_today);
  perform set_config('t.day', (select concat_ws(' ', open_paid, open_free, open_value_cents, given_paid, given_free, used, refunded, expired, payments, payments_cents, refunds_cents)
                                 from public.payment_credit_days where store_id = v_store and day = v_today), true);
  perform set_config('t.ledger', (select concat_ws(' ', count(*) filter (where reason <> 'free'), count(*) filter (where reason = 'free')) from public.payment_credits_open where store_id = v_store), true);
  perform set_config('t.none_before', (select count(*)::text from public.payment_credit_days where store_id = v_store and day < v_today), true);
  -- Again: one row, not two; a day nothing had happened yet has none.
  perform public.record_credit_day(v_today);
  perform public.record_credit_day(v_today - 30);
  perform set_config('t.rows', (select count(*)::text from public.payment_credit_days where store_id = v_store), true);
  perform set_config('t.quiet', (select count(*)::text from public.health_problems(false) where check_name = 'credits: CC Store'), true);

  -- ── Each thing that could go wrong ──
  insert into public.payment_credits (user_id, store_id, spots, reason, event_id) values (v_cy, v_store, 1, 'left_early', g1);
  perform set_config('t.no_payment', (select string_agg(check_name || ': ' || detail, '; ') from public.credit_problems(v_store)), true);
  perform public.record_credit_day(v_today);
  perform set_config('t.alert', (select string_agg(detail, '; ') from public.health_problems(false) where check_name = 'credits: CC Store'), true);
  delete from public.payment_credits where user_id = v_cy and event_id = g1;

  update public.payment_credits set value_cents = 9900 where user_id = v_cy and event_id = g_off;
  perform set_config('t.too_much', (select string_agg(check_name, ',') from public.credit_problems(v_store)), true);
  update public.payment_credits set value_cents = 1200 where user_id = v_cy and event_id = g_off;

  update public.payment_order_items set refunded_at = now(), refunded_cents = 4000 where order_id = 'cc-2';
  perform set_config('t.refunded', (select string_agg(check_name || ' ' || detail, ',') from public.credit_problems(v_store)), true);
  update public.payment_order_items set refunded_at = null, refunded_cents = null where order_id = 'cc-2';

  alter table public.event_payment_holds disable trigger user;   -- the hold guard refuses this one
  insert into public.event_payment_holds (event_id, user_id, held_at, expires_at, paid_at, paid_cents, paid_with) values (g3, v_bo, now(), now(), now(), 1200, 'credit');
  perform set_config('t.unspent', (select string_agg(check_name, ',') from public.credit_problems(v_store)), true);
  delete from public.event_payment_holds where event_id = g3 and user_id = v_bo;
  alter table public.event_payment_holds enable trigger user;

  select id into v_id from public.payment_credits where user_id = v_amy and reason = 'used';
  alter table public.payment_credits disable trigger user;
  update public.payment_credits set earned_id = null where id = v_id;
  perform set_config('t.nowhere', (select string_agg(check_name, ',') from public.credit_problems(v_store)), true);
  alter table public.payment_credits enable trigger user;
  update public.payment_credits set earned_id = (select id from public.payment_credits where user_id = v_amy and event_id = g1 and spots = 1) where id = v_id;
  perform set_config('t.clean_again', (select count(*)::text from public.credit_problems(v_store)), true);

  -- The job fills the days it missed once credits exist, and yesterday every time.
  update public.payment_credits set created_at = created_at - interval '3 days' where store_id = v_store;
  delete from public.payment_credit_days where store_id = v_store;
  perform public.check_credits();
  perform set_config('t.filled', (select count(*)::text from public.payment_credit_days where store_id = v_store), true);

  -- Nobody but the server.
  perform tests.as_user(v_host);
  begin perform 1 from public.payment_credit_days; perform set_config('t.host_reads', 'read', true);
  exception when others then perform set_config('t.host_reads', sqlstate, true); end;
  begin perform public.credit_problems(v_store); perform set_config('t.host_calls', 'called', true);
  exception when others then perform set_config('t.host_calls', sqlstate, true); end;
  reset role;
end $$;

-- ── A team pass, refunded or credited instead ──
do $$
declare
  v_host uuid := tests.create_user('ct_host');
  v_who uuid; v_store uuid; g uuid; v_case text;
begin
  insert into public.payment_stores (owner_id, name) values (v_host, 'CT Store') returning id into v_store;
  foreach v_case in array array['full', 'part', 'credited', 'free'] loop
    v_who := tests.create_user('ct_' || v_case);
    g := tests.paid_game(v_host, v_store, now() + interval '6 days');
    insert into public.event_team_passes (event_id, store_id, product_id, product_url, product_title, price_cents, spots)
    values (g, v_store, 'p-t', 'https://example.com/t', 'Team', 4000, 4);
    perform tests.as_user(v_who);
    perform public.join_with_team_pass(g, '{}');
    reset role;
    perform tests.join_and_pay(g, v_who, 'ct-' || v_case, 4000);
    perform tests.as_user(v_who);
    perform public.leave_paid_game(g, case v_case when 'credited' then 'refund' else 'credit' end);
    reset role;
    if v_case = 'credited' then
      perform tests.as_user(v_host);
      perform public.resolve_refund_request((select id from public.payment_refund_requests where user_id = v_who), 'credited');
      reset role;
    else
      if v_case = 'free' then
        insert into public.payment_credits (user_id, store_id, spots, reason) values (v_who, v_store, 1, 'free');
      end if;
      perform tests.refund_in_squarespace(v_store, 'ct-' || v_case, case v_case when 'part' then 2000 else 4000 end);
    end if;
    perform set_config('t.team_' || v_case, tests.credits(v_who, v_store)::text, true);
    if v_case = 'full' then
      perform set_config('t.team_words', (select body from public.notifications where user_id = v_who and notification_type = 'refund_resolved' order by created_at desc limit 1), true);
    end if;
  end loop;
  perform set_config('t.team_clean', (select count(*)::text from public.credit_problems(v_store)), true);
end $$;

select is(current_setting('t.team_full'), '0', 'a refunded team pass takes back every credit it left');
select is(current_setting('t.team_part'), '2', 'half refunded: half of them');
select is(current_setting('t.team_credited'), '4', 'credit instead of a refund: one for each spot paid for');
select is(current_setting('t.team_free'), '1', 'a free credit is never taken back for a refund');
select matches(current_setting('t.team_words'), 'the 4 open play credits for it are gone', 'the player is told how many');
select is(current_setting('t.team_clean'), '0', 'and all of it adds up');
select is(current_setting('t.item_spots'), '4', 'an order line for a team pass keeps how many spots it paid for');
select is(current_setting('t.free_value'), '0', 'a free credit is worth 0, whatever game it came with');
select is(current_setting('t.clean'), '0', 'everything vteam does itself adds up');
select is(current_setting('t.day'), '6 1 6400 8 1 1 1 0 4 7600 1200', 'the day: open, given, used, refunded, and what the store was paid');
select is(current_setting('t.ledger'), '6 1', 'the same number of open credits as the ledger');
select is(current_setting('t.none_before'), '0', 'one day only');
select is(current_setting('t.rows'), '1', 'running a day again replaces it, and a day before any credit has no row');
select is(current_setting('t.quiet'), '0', 'no alert while it all matches');
select is(current_setting('t.no_payment'), 'no payment: 1 given with no payment behind them', 'a credit without a payment is found');
select is(current_setting('t.alert'), '1 given with no payment behind them', '...and reaches the phone and email alerts');
select is(current_setting('t.too_much'), 'worth too much', 'credits worth more than was paid');
select is(current_setting('t.refunded'), 'refunded 4 still open after their payment was refunded', 'credits left open after a refund');
select is(current_setting('t.unspent'), 'spot without a credit', 'a spot taken with a credit nobody spent');
select is(current_setting('t.nowhere'), 'spent from nowhere', 'a spent credit that names none');
select is(current_setting('t.clean_again'), '0', 'put right, it is clean again');
select is(current_setting('t.filled'), '3', 'the job writes yesterday and the days it missed');
select is(current_setting('t.host_reads'), '42501', 'a host cannot read the daily rows');
select is(current_setting('t.host_calls'), '42501', '...or call the check');

select * from finish();
rollback;
