begin;
select plan(11);

-- Running late (#800): a player who is going says "10 min late" from 2 hours before the start to 30
-- minutes after it. The host and co-hosts get one row per late player and game (a change updates it,
-- taking it back removes it), late-dropout switches carry over, and only the RPC writes the columns.
do $$
declare
  v_host uuid := tests.create_user('rl_host');
  v_amy uuid := tests.create_user('rl_amy');     -- going
  v_cam uuid := tests.create_user('rl_cam');     -- co-host
  v_off uuid := tests.create_user('rl_off');     -- co-host with late dropouts off
  v_wes uuid := tests.create_user('rl_wes');     -- waitlisted
  g uuid := tests.create_event(v_host, now() + interval '1 hour', 120, 12);
  far uuid := tests.create_event(v_host, now() + interval '5 hours', 120, 12);
  msg text;
begin
  insert into public.event_attendees (event_id, user_id, status) values (g, v_host, 'attending');
  insert into public.event_attendees (event_id, user_id, status) values (g, v_amy, 'attending');
  insert into public.event_attendees (event_id, user_id, status) values (g, v_wes, 'waitlisted');
  insert into public.event_attendees (event_id, user_id, status) values (far, v_amy, 'attending');
  insert into public.event_cohosts (event_id, user_id, added_by) values (g, v_cam, v_host);
  insert into public.event_cohosts (event_id, user_id, added_by) values (g, v_off, v_host);
  insert into public.user_settings (user_id, notification_prefs)
  values (v_off, '{"in_app": {"late_dropout": false}}')
  on conflict (user_id) do update set notification_prefs = excluded.notification_prefs;

  perform tests.as_user(v_amy);
  perform public.set_running_late(g, 10::smallint);
  reset role;
  perform set_config('t.row', (select late_minutes || ':' || (late_at is not null) from public.event_attendees
                                where event_id = g and user_id = v_amy), true);
  perform set_config('t.who', (select string_agg(who, ',' order by who) from (
                                  select case n.user_id when v_host then 'host' when v_cam then 'cam' when v_off then 'off' else 'other' end as who
                                    from public.notifications n where n.notification_type = 'running_late' and n.data->>'event_id' = g::text) t), true);
  perform set_config('t.body', (select body || '|' || (data->>'deep_link') from public.notifications
                                 where user_id = v_host and notification_type = 'running_late'), true);
  perform set_config('t.g', g::text, true);

  perform tests.as_user(v_amy);
  perform public.set_running_late(g, 15::smallint);
  reset role;
  perform set_config('t.changed', (select count(*) || ':' || max(body) from public.notifications
                                    where user_id = v_host and notification_type = 'running_late'), true);

  perform tests.as_user(v_amy);
  perform public.set_running_late(g, null);
  reset role;
  perform set_config('t.undo', (select coalesce(late_minutes::text, 'none') || ':' || (late_at is null) from public.event_attendees
                                 where event_id = g and user_id = v_amy)
                                || '/' || (select count(*) from public.notifications where notification_type = 'running_late' and data->>'event_id' = g::text), true);

  -- Refusals.
  perform tests.as_user(v_wes);
  begin perform public.set_running_late(g, 5::smallint); msg := 'ok';
  exception when others then msg := sqlerrm; end;
  reset role;
  perform set_config('t.waitlisted', msg, true);

  perform tests.as_user(v_amy);
  begin perform public.set_running_late(far, 5::smallint); msg := 'ok';
  exception when others then msg := sqlerrm; end;
  reset role;
  perform set_config('t.early', msg, true);

  perform tests.as_user(v_amy);
  begin perform public.set_running_late(g, 7::smallint); msg := 'ok';
  exception when others then msg := sqlerrm; end;
  reset role;
  perform set_config('t.minutes', msg, true);

  perform tests.as_user(v_host);
  begin perform public.set_running_late(g, 5::smallint); msg := 'ok';
  exception when others then msg := sqlerrm; end;
  reset role;
  perform set_config('t.host', msg, true);

  -- A direct write can't set the columns (the host moving Amy to a team keeps them as they were).
  update public.event_attendees set late_minutes = 30, late_at = now(), team_number = 2 where event_id = g and user_id = v_amy;
  perform set_config('t.direct', (select coalesce(late_minutes::text, 'none') || ':' || team_number from public.event_attendees
                                   where event_id = g and user_id = v_amy), true);

  perform set_config('t.anon', (select has_function_privilege('anon', 'public.set_running_late(uuid, smallint)', 'execute')::text), true);
end;
$$;

select is(current_setting('t.row'), '10:true', 'the player''s row says 10 minutes, with when they said it');
select is(current_setting('t.who'), 'cam,host', 'the host and co-hosts hear about it; a co-host with late dropouts off doesn''t');
select is(current_setting('t.body'), 'rl_amy is running 10 min late.|/event/' || current_setting('t.g') || '?tab=1', 'it names the player and opens the People tab');
select matches(current_setting('t.changed'), '^1:.*15 min late\.$', 'changing it updates the same unread row');
select is(current_setting('t.undo'), 'none:true/0', 'taking it back clears the row and the notices');
select is(current_setting('t.waitlisted'), 'Only players who are going can say they''re late.', 'the waitlist can''t');
select is(current_setting('t.early'), 'You can say you''re late from 2 hours before the start.', 'not more than 2 hours before the start');
select is(current_setting('t.minutes'), 'Pick 5, 10, 15 or 30 minutes.', 'only the offered minutes');
select is(current_setting('t.host'), 'You''re hosting this game.', 'the host can''t');
select is(current_setting('t.direct'), 'none:2', 'a direct update keeps the late columns and saves the rest');
select is(current_setting('t.anon'), 'false', 'guests can''t call it');

select * from finish();
rollback;
