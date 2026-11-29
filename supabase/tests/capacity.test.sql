begin;
select plan(3);

do $$
declare
  v_host uuid := tests.create_user('cap_host');
  v_p1 uuid := tests.create_user('cap_p1');
  v_p2 uuid := tests.create_user('cap_p2');
  v_event uuid := tests.create_event(v_host, now() + interval '2 days', 120, 1);
  v_p2_status_before text;
  v_p2_status_after text;
  v_notif_count int;
begin
  insert into public.event_attendees (event_id, user_id, status) values (v_event, v_p1, 'attending');
  insert into public.event_attendees (event_id, user_id, status) values (v_event, v_p2, 'attending');

  select status into v_p2_status_before from public.event_attendees where event_id = v_event and user_id = v_p2;

  -- p1 leaves -> oldest waitlisted player (p2) is promoted and notified.
  delete from public.event_attendees where event_id = v_event and user_id = v_p1;

  select status into v_p2_status_after from public.event_attendees where event_id = v_event and user_id = v_p2;
  select count(*) into v_notif_count from public.notifications where user_id = v_p2 and type = 'waitlist_promoted';

  perform set_config('test.cap_before', coalesce(v_p2_status_before, ''), true);
  perform set_config('test.cap_after', coalesce(v_p2_status_after, ''), true);
  perform set_config('test.cap_notifs', v_notif_count::text, true);
end;
$$;

select is(current_setting('test.cap_before'), 'waitlisted', 'joining a full event places player on waitlist');
select is(current_setting('test.cap_after'), 'attending', 'leaving promotes oldest waitlisted player');
select ok(current_setting('test.cap_notifs')::int >= 1, 'promoted player receives waitlist_promoted notification');

select * from finish();
rollback;
