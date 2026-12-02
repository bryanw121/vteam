begin;
select plan(3);

do $$
declare
  v_host uuid := tests.create_user('rem_host');
  v_p1 uuid := tests.create_user('rem_p1');
  v_soon uuid := tests.create_event(v_host, now() + interval '45 minutes', 120, 12);
  v_far uuid := tests.create_event(v_host, now() + interval '5 days', 120, 12);
  v_first int;
  v_second int;
  v_late int;
begin
  -- Joined well before the reminder window (default lead 120 minutes).
  insert into public.event_attendees (event_id, user_id, status, joined_at) values
    (v_soon, v_p1, 'attending', now() - interval '1 day'),
    (v_far, v_p1, 'attending', now() - interval '1 day');

  perform public.send_event_reminders();
  select count(*) into v_first from public.event_reminder_log where event_id = v_soon and user_id = v_p1;

  perform public.send_event_reminders();
  select count(*) into v_second from public.event_reminder_log where event_id = v_soon and user_id = v_p1;

  -- Leaving within 24h notifies the host; leaving 5 days out does not.
  delete from public.event_attendees where event_id = v_far and user_id = v_p1;
  delete from public.event_attendees where event_id = v_soon and user_id = v_p1;
  select count(*) into v_late from public.notifications
  where user_id = v_host and notification_type = 'late_dropout';

  perform set_config('test.rem_first', v_first::text, true);
  perform set_config('test.rem_second', v_second::text, true);
  perform set_config('test.rem_late', v_late::text, true);
end;
$$;

select is(current_setting('test.rem_first')::int, 1, 'send_event_reminders logs once inside the lead time');
select is(current_setting('test.rem_second')::int, 1, 'second send_event_reminders run is idempotent');
select is(current_setting('test.rem_late')::int, 1, 'late_dropout fires only for leaving within 24h');

select * from finish();
rollback;
