-- Alerts when something is down: a problem must last two runs before anyone is told, is told
-- once (again only after 12 h), and recovery is told. No config row (beta) means no notices.
-- Notices are pg_net requests, queued in this transaction and rolled back, so nothing is sent.
begin;
select plan(7);

do $$
declare
  v_host uuid := tests.create_user('alert_host');
  v_amy uuid := tests.create_user('alert_amy');
  v_store uuid;
  g uuid;
  v_queue0 bigint; v_n int;
begin
  -- Beta: no config, nothing sent, nothing remembered.
  delete from public.alert_config;
  perform set_config('t.beta', public.run_health_alerts(false)::text, true);

  insert into public.alert_config (ntfy_topic, email) values ('vteam-alerts-test0000', 'owner@example.test');
  insert into public.payment_stores (owner_id, name, last_synced_at) values (v_host, 'Stalled Store', now() - interval '1 hour') returning id into v_store;
  g := tests.paid_game(v_host, v_store, now() + interval '2 days');
  insert into public.event_attendees (event_id, user_id) values (g, v_amy);
  update public.event_payment_holds set held_at = now() - interval '15 minutes', expires_at = now() + interval '5 minutes' where event_id = g;

  perform set_config('t.problem', (exists (select 1 from public.health_problems(false) where check_name = 'payments: Stalled Store'))::text, true);

  select count(*) into v_queue0 from net.http_request_queue;
  delete from public.alert_state;
  perform public.run_health_alerts(false);                    -- first run: remembered, not told
  perform set_config('t.first_quiet', (select failing::text from public.alert_state where check_name = 'payments: Stalled Store'), true);
  perform public.run_health_alerts(false);                    -- second run: told
  perform set_config('t.told', (select failing::text from public.alert_state where check_name = 'payments: Stalled Store'), true);
  perform set_config('t.queued', ((select count(*) from net.http_request_queue) > v_queue0)::text, true);
  select count(*) into v_queue0 from net.http_request_queue;
  perform public.run_health_alerts(false);                    -- third run: still failing, not told again
  perform set_config('t.once', ((select count(*) from net.http_request_queue) = v_queue0)::text, true);

  update public.payment_stores set last_synced_at = now() where id = v_store;   -- the check runs again
  perform public.run_health_alerts(false);
  perform set_config('t.recovered', (not exists (select 1 from public.alert_state where check_name = 'payments: Stalled Store'))::text, true);
  perform set_config('t.recovery_sent', ((select count(*) from net.http_request_queue) > v_queue0)::text, true);
end;
$$;

select is(current_setting('t.beta'), '0', 'without a config row (beta) nothing is sent');
select is(current_setting('t.problem'), 'true', 'players waiting to pay with no Squarespace check is a problem');
select is(current_setting('t.first_quiet'), 'false', 'one failing run is remembered but nobody is told yet');
select is(current_setting('t.told'), 'true', 'two runs in a row: the alert goes out');
select is(current_setting('t.queued'), 'true', 'as a push (with an email copy)');
select is(current_setting('t.once'), 'true', 'a third failing run does not repeat it');
select ok(current_setting('t.recovered') = 'true' and current_setting('t.recovery_sent') = 'true', 'when it clears, "back to normal" goes out and the state is cleared');

select * from finish();
rollback;
