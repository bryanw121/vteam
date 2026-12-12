-- A time poll's voters hear first when its game is posted (#673). Maya's club votes on
-- Sat 4:00 PM (A) or Sun 2:00 PM (B). When the poll closes she is told once; when she posts the
-- Sat game, only Sat's voters hear, never the host, a co-host, someone already in, someone who
-- silenced her, an ex-member or someone with club notifications off, and never twice.
begin;
select plan(11);

do $$
declare
  v_maya uuid := tests.create_user('pg_maya');   -- owner, hosts the game
  v_amy  uuid := tests.create_user('pg_amy');    -- picked Sat: told
  v_cam  uuid := tests.create_user('pg_cam');    -- picked Sat, co-host
  v_ron  uuid := tests.create_user('pg_ron');    -- picked Sat, already joined
  v_sid  uuid := tests.create_user('pg_sid');    -- picked Sat, silenced Maya
  v_ex   uuid := tests.create_user('pg_ex');     -- picked Sat, then left the club
  v_off  uuid := tests.create_user('pg_off');    -- picked Sat, Clubs and tournaments off
  v_bob  uuid := tests.create_user('pg_bob');    -- picked Sun
  v_city uuid := (select id from public.major_cities limit 1);
  v_club uuid;
  v_post uuid;
  v_a uuid;
  v_b uuid;
  g1 uuid;
  g2 uuid;
  v_err text;
  v_sat timestamptz := date_trunc('hour', now()) + interval '3 days';
  v_sun timestamptz := date_trunc('hour', now()) + interval '4 days';
begin
  insert into public.clubs (name, created_by, major_city_id) values ('Eastside Sand Social', v_maya, v_city) returning id into v_club;
  insert into public.club_members (club_id, user_id, role) values (v_club, v_maya, 'owner')
    on conflict (club_id, user_id) do update set role = 'owner';
  insert into public.club_members (club_id, user_id)
  select v_club, u from unnest(array[v_amy, v_cam, v_ron, v_sid, v_ex, v_off, v_bob]) u;

  insert into public.club_posts (club_id, created_by, body) values (v_club, v_maya, 'When can you play?') returning id into v_post;
  insert into public.club_polls (post_id, kind, closes_at) values (v_post, 'time', now() + interval '1 day');
  insert into public.club_poll_options (post_id, position, label, starts_at) values (v_post, 0, 'Sat · 4:00 PM', v_sat) returning id into v_a;
  insert into public.club_poll_options (post_id, position, label, starts_at) values (v_post, 1, 'Sun · 2:00 PM', v_sun) returning id into v_b;
  insert into public.club_poll_votes (option_id, post_id, user_id)
  select v_a, v_post, u from unnest(array[v_amy, v_cam, v_ron, v_sid, v_ex, v_off]) u;
  insert into public.club_poll_votes (option_id, post_id, user_id) values (v_b, v_post, v_bob);

  insert into public.chat_silences (user_id, silenced_user_id) values (v_sid, v_maya);
  insert into public.user_settings (user_id, notification_prefs)
  values (v_off, '{"in_app": {"club_poll": false}, "push": {"club_poll": false}}')
  on conflict (user_id) do update set notification_prefs = excluded.notification_prefs;

  -- Still open: nobody is told it closed.
  perform set_config('t.open_run', public.notify_closed_polls()::text, true);

  -- It closes: Maya hears once.
  update public.club_polls set closes_at = now() - interval '1 minute' where post_id = v_post;
  perform set_config('t.closed_run', public.notify_closed_polls()::text, true);
  perform set_config('t.closed_again', public.notify_closed_polls()::text, true);
  perform set_config('t.closed_title', (select title || ' | ' || body from public.notifications
                                        where user_id = v_maya and notification_type = 'club_poll_closed'), true);

  delete from public.club_members where club_id = v_club and user_id = v_ex;

  -- Maya posts the Sat game.
  g1 := tests.create_event(v_maya, v_sat, 120, 12);
  update public.events set club_id = v_club, title = 'Eastside Sand Social: Sat sand' where id = g1;
  insert into public.event_cohosts (event_id, user_id, added_by) values (g1, v_cam, v_maya);
  insert into public.event_attendees (event_id, user_id, status) values (g1, v_ron, 'attending');

  -- A member who isn't an owner can't link it.
  perform tests.as_user(v_amy);
  begin perform public.link_poll_event(v_post, g1, v_a, true); v_err := 'none'; exception when others then v_err := sqlstate; end;
  reset role;
  perform set_config('t.member_err', v_err, true);

  perform tests.as_user(v_maya);
  perform set_config('t.told', public.link_poll_event(v_post, g1, v_a, true)::text, true);
  perform set_config('t.told_again', public.link_poll_event(v_post, g1, v_a, true)::text, true);
  reset role;

  perform set_config('t.who', (
    select coalesce(string_agg(case n.user_id when v_amy then 'amy' when v_cam then 'cam' when v_ron then 'ron' when v_sid then 'sid'
                                              when v_ex then 'ex' when v_off then 'off' when v_bob then 'bob' when v_maya then 'maya' else 'other' end,
                               ','), '')
      from public.notifications n where n.notification_type = 'poll_game' and n.data->>'event_id' = g1::text), true);
  perform set_config('t.amy_msg', (select title || ' | ' || body from public.notifications
                                    where user_id = v_amy and notification_type = 'poll_game'), true);
  perform set_config('t.amy_logged', (select count(*)::text from public.game_alert_log where user_id = v_amy and event_id = g1), true);

  -- Tie: a second game for Sun tells only Sun's voter, and says the time moved.
  g2 := tests.create_event(v_maya, v_sun + interval '1 hour', 120, 12);
  update public.events set club_id = v_club where id = g2;
  perform tests.as_user(v_maya);
  perform public.link_poll_event(v_post, g2, v_b, true);
  reset role;
  perform set_config('t.sun_who', (select string_agg(case n.user_id when v_bob then 'bob' else 'other' end, ',')
                                     from public.notifications n where n.notification_type = 'poll_game' and n.data->>'event_id' = g2::text), true);
  perform set_config('t.bob_title', (select title from public.notifications where user_id = v_bob and notification_type = 'poll_game'), true);

  -- The 2-arg version still links without telling anyone.
  perform tests.as_user(v_maya);
  perform public.link_poll_event(v_post, g1);
  reset role;
  perform set_config('t.linked', ((select event_id from public.club_polls where post_id = v_post) = g1)::text, true);
end;
$$;

select is(current_setting('t.open_run'), '0', 'an open poll tells nobody it closed');
select is(current_setting('t.closed_run'), '1', 'when it closes, the owner is told');
select is(current_setting('t.closed_again'), '0', 'once per poll');
select matches(current_setting('t.closed_title'), '^Your poll closed: Sat · 4:00 PM won \| 6 of 7 picked it\. ', 'it names the winner and how many picked it');
select is(current_setting('t.member_err'), '42501', 'a member who isn''t an owner can''t link a game');
select is(current_setting('t.who'), 'amy', 'only Sat''s voters hear: not the host, a co-host, someone already in, someone who silenced the host, an ex-member or someone with club notifications off');
select is(current_setting('t.told') || '/' || current_setting('t.told_again'), '1/0', 'it returns how many were told, and a second call tells nobody again');
select matches(current_setting('t.amy_msg'), '^Sat · 4:00 PM won\. The game is up \| You picked it\. Eastside Sand Social · Test Court · 12 of 12 spots open$', 'the voter''s message');
select is(current_setting('t.amy_logged'), '1', 'they are logged so the new game alert skips them');
select ok(current_setting('t.sun_who') = 'bob' and current_setting('t.bob_title') like 'Your pick Sun · 2:00 PM is now %', 'a tie''s other game tells only its own voters, and says the time moved');
select is(current_setting('t.linked'), 'true', 'the 2-arg link still works');

select * from finish();
rollback;
