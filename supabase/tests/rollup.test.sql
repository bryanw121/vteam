begin;
select plan(2);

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

select * from finish();
rollback;
