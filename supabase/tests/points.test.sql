begin;
select plan(5);

-- Ended open-play event awards 2 points; tournament awards 5; idempotent on re-run;
-- cancelled event and players who left earn 0.
do $$
declare
  v_host uuid := tests.create_user('pts_host');
  v_p1 uuid := tests.create_user('pts_p1');
  v_p2 uuid := tests.create_user('pts_p2');
  v_open uuid := tests.create_event(v_host, now() - interval '5 hours', 120, 12, array['Open Play']);
  v_tourney uuid := tests.create_event(v_host, now() - interval '5 hours', 120, 12, array['Tournament']);
  v_cancelled uuid := tests.create_event(v_host, now() - interval '5 hours', 120, 12, array['Open Play']);
begin
  insert into public.event_attendees (event_id, user_id, status) values
    (v_open, v_p1, 'attending'),
    (v_tourney, v_p1, 'attending'),
    (v_cancelled, v_p2, 'attending');

  update public.events set cancelled_at = now() - interval '6 hours' where id = v_cancelled;

  perform public.award_event_points();
  perform set_config('test.p1_first', (select coalesce(sum(points), 0)::text from public.point_events where user_id = v_p1), true);
  perform set_config('test.p2_cancelled', (select coalesce(sum(points), 0)::text from public.point_events where user_id = v_p2), true);

  -- Re-running award_event_points must be idempotent.
  perform public.award_event_points();
  perform set_config('test.p1_second', (select coalesce(sum(points), 0)::text from public.point_events where user_id = v_p1), true);
  perform set_config('test.open_pts', (select coalesce(sum(points), 0)::text from public.point_events where user_id = v_p1 and event_id = v_open), true);
  perform set_config('test.tourney_pts', (select coalesce(sum(points), 0)::text from public.point_events where user_id = v_p1 and event_id = v_tourney), true);
end;
$$;

select is(current_setting('test.open_pts')::int, 2, 'ended open play awards 2 points');
select is(current_setting('test.tourney_pts')::int, 5, 'ended tournament awards 5 points');
select is(current_setting('test.p1_first')::int, 7, 'total points after first run is 7');
select is(current_setting('test.p1_second')::int, 7, 'second award_event_points run is idempotent');
select is(current_setting('test.p2_cancelled')::int, 0, 'cancelled event awards 0 points');

select * from finish();
rollback;
