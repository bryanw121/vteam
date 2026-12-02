begin;
select plan(5);

-- award_event_points(): 2 points for an ended game, 5 for a Tournament-tagged
-- one, idempotent on re-run, nothing for a cancelled game.
do $$
declare
  v_start timestamptz := now() - interval '5 hours';
  v_host uuid := tests.create_user('pts_host');
  v_p1 uuid := tests.create_user('pts_p1');
  v_p2 uuid := tests.create_user('pts_p2');
  v_open uuid := tests.create_event(v_host, v_start, 120, 12);
  v_tourney uuid := tests.create_event(v_host, v_start, 120, 12, array['Tournament']);
  v_cancelled uuid := tests.create_event(v_host, v_start, 120, 12);
begin
  -- joined before the start (someone added after the end did not attend).
  insert into public.event_attendees (event_id, user_id, status, joined_at) values
    (v_open, v_p1, 'attending', v_start - interval '1 day'),
    (v_tourney, v_p1, 'attending', v_start - interval '1 day'),
    (v_cancelled, v_p2, 'attending', v_start - interval '1 day');

  update public.events set cancelled_at = v_start - interval '1 hour' where id = v_cancelled;

  perform public.award_event_points();
  perform set_config('test.p1_first', (select coalesce(sum(amount), 0)::text from public.point_events where user_id = v_p1), true);
  perform set_config('test.p2_cancelled', (select coalesce(sum(amount), 0)::text from public.point_events where user_id = v_p2), true);

  perform public.award_event_points();
  perform set_config('test.p1_second', (select coalesce(sum(amount), 0)::text from public.point_events where user_id = v_p1), true);
  perform set_config('test.open_pts', (select coalesce(sum(amount), 0)::text from public.point_events where user_id = v_p1 and event_id = v_open), true);
  perform set_config('test.tourney_pts', (select coalesce(sum(amount), 0)::text from public.point_events where user_id = v_p1 and event_id = v_tourney), true);
end;
$$;

select is(current_setting('test.open_pts')::int, 2, 'ended game awards 2 points');
select is(current_setting('test.tourney_pts')::int, 5, 'ended Tournament-tagged game awards 5 points');
select is(current_setting('test.p1_first')::int, 7, 'total after the first run is 7');
select is(current_setting('test.p1_second')::int, 7, 'second award_event_points run is idempotent');
select is(current_setting('test.p2_cancelled')::int, 0, 'cancelled game awards 0 points');

select * from finish();
rollback;
