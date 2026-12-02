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
  -- enforce_event_capacity(): the insert past max_attendees is saved as waitlisted.
  insert into public.event_attendees (event_id, user_id, status) values (v_event, v_p1, 'attending');
  insert into public.event_attendees (event_id, user_id, status) values (v_event, v_p2, 'attending');
  select status into v_p2_status_before from public.event_attendees where event_id = v_event and user_id = v_p2;

  -- p1 leaves; the host promotes p2 (an UPDATE) -> notify_on_waitlist_promoted().
  delete from public.event_attendees where event_id = v_event and user_id = v_p1;
  update public.event_attendees set status = 'attending' where event_id = v_event and user_id = v_p2;

  select status into v_p2_status_after from public.event_attendees where event_id = v_event and user_id = v_p2;
  select count(*) into v_notif_count from public.notifications
  where user_id = v_p2 and notification_type = 'waitlist_promoted';

  perform set_config('test.cap_before', coalesce(v_p2_status_before, ''), true);
  perform set_config('test.cap_after', coalesce(v_p2_status_after, ''), true);
  perform set_config('test.cap_notifs', v_notif_count::text, true);
end;
$$;

select is(current_setting('test.cap_before'), 'waitlisted', 'joining a full event saves the player as waitlisted');
select is(current_setting('test.cap_after'), 'attending', 'promoting from the waitlist makes the player attending');
select is(current_setting('test.cap_notifs')::int, 1, 'promoted player gets one waitlist_promoted notification');

select * from finish();
rollback;
