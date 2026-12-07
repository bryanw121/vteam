-- Dec 6 2026: Monthly active read 108 with ~36 real people. A page load alone (one heartbeat, then
-- gone) counted as a person, and a guest who later signed in counted twice. These are the rules
-- every admin count now uses (metrics_sessions / metrics_person / metrics_engaged_session).
begin;
select plan(9);

do $$
declare
  v_admin uuid := tests.create_user('mp_admin');
  v_ana uuid := tests.create_user('mp_ana');
  v_test uuid := tests.create_user('mp_test');
begin
  insert into public.app_admins (user_id) values (v_admin) on conflict do nothing;
  insert into public.metrics_excluded_users (user_id) values (v_test) on conflict do nothing;
  insert into public.app_sessions (id, user_id, anon_id, platform, app_version, screen, heartbeats, started_at, last_seen) values
    -- Ana browsed as a guest on her phone for 3 minutes, then signed in on it: one person.
    ('mp-sess-0001', null, 'mp-dev-ana', 'web', '1', '/', 4, now() - interval '3 days', now() - interval '3 days' + interval '3 minutes'),
    ('mp-sess-0002', v_ana, 'mp-dev-ana', 'web', '1', '/', 2, now() - interval '2 days', now() - interval '2 days' + interval '2 minutes'),
    -- A link preview: one heartbeat, nothing done.
    ('mp-sess-0003', null, 'mp-dev-preview', 'web', '1', '/event/[id]', 1, now() - interval '1 day', now() - interval '1 day'),
    -- A guest who stayed 20 s but opened a session sheet: counted.
    ('mp-sess-0004', null, 'mp-dev-quick-doer', 'web', '1', '/', 1, now() - interval '1 day', now() - interval '1 day' + interval '20 seconds'),
    -- A crawler that stayed long.
    ('mp-sess-0005', null, 'mp-dev-bot', 'web', '1', '/', 9, now() - interval '1 day', now() - interval '1 day' + interval '9 minutes'),
    -- A test account.
    ('mp-sess-0006', v_test, 'mp-dev-test', 'web', '1', '/', 5, now() - interval '1 day', now() - interval '1 day' + interval '5 minutes');
  insert into public.app_events (name, props, session_id, anon_id) values
    ('session_start', '{}'::jsonb, 'mp-sess-0003', 'mp-dev-preview'),
    ('screen_view', '{"screen":"/event/[id]"}'::jsonb, 'mp-sess-0003', 'mp-dev-preview'),
    ('outside_session_opened', '{}'::jsonb, 'mp-sess-0004', 'mp-dev-quick-doer'),
    ('session_start', '{"bot":true}'::jsonb, 'mp-sess-0005', 'mp-dev-bot');
  perform set_config('test.mp_admin', v_admin::text, true);
  perform set_config('test.mp_ana', v_ana::text, true);
end $$;

select is(public.metrics_person(null, 'mp-dev-ana'), current_setting('test.mp_ana'), 'a device that signed in later is that account');
select is(public.metrics_person(null, 'mp-dev-preview'), 'mp-dev-preview', 'a device nobody signed in on is itself');
select ok(not public.metrics_engaged_session('mp-sess-0003', null, 1), 'one heartbeat and only automatic events is a quick visit');
select ok(public.metrics_engaged_session('mp-sess-0004', null, 1), 'doing something counts even under a minute');
select ok(public.metrics_engaged_session('mp-sess-0001', null, 4), 'staying a minute or more counts');
select is(
  (select count(*)::int from public.metrics_sessions(now() - interval '7 days', now()) where id in ('mp-sess-0005', 'mp-sess-0006')),
  0, 'crawlers and test accounts are left out');

select tests.as_user(current_setting('test.mp_admin')::uuid);
select is((public.admin_metrics_overview(current_date - 6, current_date)->>'mau')::int, 2,
  'monthly active: Ana once (guest + signed in) and the guest who did something');
select is((public.admin_metrics_overview(current_date - 6, current_date)->>'quick_visitors')::int, 1,
  'the link preview is shown as a quick visit, not a person');
reset role;

select tests.as_user(tests.create_user('mp_player'));
select throws_ok($$ select * from public.metrics_sessions(now() - interval '1 day', now()) $$, '42501', null, 'players cannot read sessions');
reset role;

select * from finish();
rollback;
