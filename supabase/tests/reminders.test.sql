-- Game reminders (Dec 5 2026): by default the day before and 2 hours before, each sent once;
-- several leads due in one run make one reminder; older app builds that write the single
-- reminder_lead_minutes keep working; a game reminded under the old one-reminder log gets no repeat.
begin;
select plan(10);

do $$
declare
  v_host uuid := tests.create_user('rem_host');
  v_p1 uuid := tests.create_user('rem_p1');
  v_p2 uuid := tests.create_user('rem_p2');
  v_p3 uuid := tests.create_user('rem_p3');
  v_soon uuid := tests.create_event(v_host, now() + interval '45 minutes', 120, 12);
  v_tomorrow uuid := tests.create_event(v_host, now() + interval '20 hours', 120, 12);
  v_far uuid := tests.create_event(v_host, now() + interval '5 days', 120, 12);
  v_old uuid := tests.create_event(v_host, now() + interval '30 minutes', 120, 12);
  v_n int;
begin
  -- All joined well before any reminder window.
  insert into public.event_attendees (event_id, user_id, status, joined_at) values
    (v_soon, v_p1, 'attending', now() - interval '3 days'),
    (v_tomorrow, v_p1, 'attending', now() - interval '3 days'),
    (v_far, v_p1, 'attending', now() - interval '3 days'),
    (v_old, v_p3, 'attending', now() - interval '3 days');
  -- p3 was reminded about v_old under the old one-reminder log.
  insert into public.event_reminder_log (event_id, user_id) values (v_old, v_p3);

  perform public.send_event_reminders();

  select count(*) into v_n from public.notifications where user_id = v_p1 and notification_type = 'event_reminder' and data->>'event_id' = v_soon::text;
  perform set_config('t.soon_notes', v_n::text, true);
  select count(*) into v_n from public.event_reminder_sent where event_id = v_soon and user_id = v_p1;
  perform set_config('t.soon_logged', v_n::text, true);
  select count(*) into v_n from public.notifications where user_id = v_p1 and notification_type = 'event_reminder' and data->>'event_id' = v_tomorrow::text;
  perform set_config('t.tomorrow_notes', v_n::text, true);
  select count(*) into v_n from public.event_reminder_sent where event_id = v_tomorrow and user_id = v_p1 and lead_minutes = 120;
  perform set_config('t.tomorrow_2h', v_n::text, true);
  select count(*) into v_n from public.notifications where user_id = v_p3 and notification_type = 'event_reminder';
  perform set_config('t.old_notes', v_n::text, true);

  perform public.send_event_reminders();
  select count(*) into v_n from public.notifications where user_id = v_p1 and notification_type = 'event_reminder';
  perform set_config('t.after_second_run', v_n::text, true);

  -- An older app build writes the single lead; a new one writes the list.
  insert into public.user_settings (user_id, reminder_lead_minutes) values (v_p2, 60)
    on conflict (user_id) do update set reminder_lead_minutes = 60;
  perform set_config('t.old_build_leads', (select reminder_leads::text from public.user_settings where user_id = v_p2), true);
  update public.user_settings set reminder_leads = '{1440}' where user_id = v_p2;
  perform set_config('t.new_build_single', (select reminder_lead_minutes::text from public.user_settings where user_id = v_p2), true);
  update public.user_settings set reminder_leads = '{}' where user_id = v_p2;
  perform set_config('t.empty_single', (select reminder_lead_minutes::text from public.user_settings where user_id = v_p2), true);

  -- Leaving within 24h notifies the host; leaving 5 days out does not.
  delete from public.event_attendees where event_id = v_far and user_id = v_p1;
  delete from public.event_attendees where event_id = v_soon and user_id = v_p1;
  select count(*) into v_n from public.notifications where user_id = v_host and notification_type = 'late_dropout';
  perform set_config('t.late', v_n::text, true);
end;
$$;

select is(current_setting('t.soon_notes')::int, 1, 'two leads due in one run make one reminder');
select is(current_setting('t.soon_logged')::int, 2, 'both leads are logged as sent');
select is(current_setting('t.tomorrow_notes')::int, 1, 'a game 20 hours out gets the day-before reminder');
select is(current_setting('t.tomorrow_2h')::int, 0, '... and its 2-hours-before reminder is still to come');
select is(current_setting('t.old_notes')::int, 0, 'a game already reminded under the old log is not reminded again');
select is(current_setting('t.after_second_run')::int, 2, 'a second run sends nothing new');
select is(current_setting('t.old_build_leads'), '{60}', 'an older build''s single lead becomes the list');
select is(current_setting('t.new_build_single'), '1440', 'a new list sets the single lead older builds read');
select is(current_setting('t.empty_single'), '120', 'no reminders leaves the old column on its default');
select is(current_setting('t.late')::int, 1, 'late_dropout fires only for leaving within 24h');

select * from finish();
rollback;
