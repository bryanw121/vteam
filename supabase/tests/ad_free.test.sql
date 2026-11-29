begin;
select plan(3);

do $$
declare
  v_user uuid := tests.create_user('adfree_user');
  v_first timestamptz;
  v_second timestamptz;
  v_failed boolean := false;
begin
  -- 99 points is not enough to redeem (needs 100).
  insert into public.point_events (user_id, points, reason) values (v_user, 99, 'seed_99');
  perform tests.as_user(v_user);
  begin
    perform public.redeem_ad_free();
  exception when others then
    v_failed := true;
  end;
  reset role;
  perform set_config('test.failed_at_99', v_failed::text, true);

  -- Top up to 200 points and redeem twice: second redeem extends from first expiry.
  insert into public.point_events (user_id, points, reason) values (v_user, 101, 'seed_101');
  perform tests.as_user(v_user);
  v_first := public.redeem_ad_free();
  v_second := public.redeem_ad_free();
  reset role;

  perform set_config('test.first_days', round(extract(epoch from (v_first - now())) / 86400)::text, true);
  perform set_config('test.diff_days', round(extract(epoch from (v_second - v_first)) / 86400)::text, true);
end;
$$;

select is(current_setting('test.failed_at_99')::boolean, true, 'redeem_ad_free fails with 99 points');
select is(current_setting('test.first_days')::int, 30, 'first redeem grants 30 days');
select is(current_setting('test.diff_days')::int, 30, 'second redeem extends by another 30 days');

select * from finish();
rollback;
