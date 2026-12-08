begin;
select plan(8);

do $$
declare
  v_day date := (now() - interval '2 days')::date;
  v_u1 uuid := tests.create_user('roll_u1');
  v_u2 uuid := tests.create_user('roll_u2');
  v_first int;
  v_second int;
begin
  insert into public.app_events (user_id, name, created_at) values
    (v_u1, 'pgtap_rollup_probe', v_day + interval '10 hours'),
    (v_u1, 'pgtap_rollup_probe', v_day + interval '11 hours'),
    (v_u2, 'pgtap_rollup_probe', v_day + interval '12 hours');

  perform public.rollup_app_events();
  select people into v_first from public.app_events_daily where day = v_day and name = 'pgtap_rollup_probe';

  perform public.rollup_app_events();
  select people into v_second from public.app_events_daily where day = v_day and name = 'pgtap_rollup_probe';

  perform set_config('test.roll_first', coalesce(v_first, 0)::text, true);
  perform set_config('test.roll_second', coalesce(v_second, 0)::text, true);
end;
$$;

select is(current_setting('test.roll_first')::int, 2, 'rollup_app_events counts distinct people per day');
select is(current_setting('test.roll_second')::int, 2, 'rollup_app_events is idempotent on re-run');

-- Hourly summaries (Dec 2 2026): counted per hour, idempotent, and nothing raw is deleted.
do $$
declare
  v_hour timestamptz := date_trunc('hour', now()) - interval '3 hours';
  v_u1 uuid := tests.create_user('roll_h1');
  v_u2 uuid := tests.create_user('roll_h2');
begin
  insert into public.app_events (user_id, name, created_at) values
    (v_u1, 'pgtap_hourly_probe', v_hour + interval '5 minutes'),
    (v_u2, 'pgtap_hourly_probe', v_hour + interval '20 minutes'),
    (v_u2, 'pgtap_hourly_probe', v_hour + interval '70 minutes');
  insert into public.app_online_samples (at, online, signed_in) values
    (v_hour + interval '1 minute', 3, 1), (v_hour + interval '2 minutes', 5, 2)
  on conflict (at) do nothing;
  perform public.rollup_app_events_hourly();
  perform public.rollup_app_events_hourly();
  perform public.rollup_app_online_hourly();
  perform set_config('test.h_events', (select events from public.app_events_hourly where hour = v_hour and name = 'pgtap_hourly_probe')::text, true);
  perform set_config('test.h_people', (select people from public.app_events_hourly where hour = v_hour and name = 'pgtap_hourly_probe')::text, true);
  perform set_config('test.h_peak', (select peak from public.app_online_hourly where hour = v_hour)::text, true);
  -- cron-missing-ok: only checks that neither job deletes anything, which holds when they're absent
  perform set_config('test.h_jobs', (select string_agg(command, ' ') from cron.job where jobname in ('prune-app-events', 'prune-app-online'))::text, true);
end;
$$;

select is(current_setting('test.h_events')::int, 2, 'rollup_app_events_hourly counts each hour on its own, and a re-run changes nothing');
select is(current_setting('test.h_people')::int, 2, 'rollup_app_events_hourly counts distinct people per hour');
select ok(current_setting('test.h_peak')::int >= 5, 'rollup_app_online_hourly keeps the hour''s peak');
select ok(coalesce(current_setting('test.h_jobs', true), '') !~* 'delete', 'the nightly metrics jobs no longer delete anything');

-- Older than 180 days: kept, but no longer anyone's.
do $$
declare v_u uuid := tests.create_user('roll_old');
begin
  insert into public.app_events (user_id, anon_id, session_id, name, created_at) values
    (v_u, 'dev-old', 'sess-old-0001', 'pgtap_old_probe', now() - interval '200 days'),
    (v_u, 'dev-new', 'sess-new-0001', 'pgtap_new_probe', now() - interval '10 days');
  perform public.anonymize_old_usage();
  perform set_config('test.old_anon', (select (user_id is null and anon_id is null and session_id is null)::text from public.app_events where name = 'pgtap_old_probe'), true);
  perform set_config('test.new_kept', (select (user_id = v_u)::text from public.app_events where name = 'pgtap_new_probe'), true);
end;
$$;

select ok(current_setting('test.old_anon')::boolean, 'events older than 180 days are kept with no account, device or session');
select ok(current_setting('test.new_kept')::boolean, 'recent events keep their account');

select * from finish();
rollback;
