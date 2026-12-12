begin;
select plan(13);

-- They picked the time, so they hear first (#673). When the owner posts the game made from a time
-- poll, the members who picked that time are told at once (poll_game) and the new game alert skips
-- them; nobody else is, and nobody twice. When a time poll closes without a game, the club's owners
-- are told once which time won (club_poll_closed).

create or replace function pg_tmp_poll(p_club uuid, p_owner uuid, p_closes timestamptz, p_labels text[], p_starts timestamptz[])
returns uuid language plpgsql as $$
declare post uuid; i integer;
begin
  insert into public.club_posts (club_id, created_by, body) values (p_club, p_owner, 'Which night works?') returning id into post;
  insert into public.club_polls (post_id, kind, multi, closes_at) values (post, 'time', true, p_closes);
  for i in 1 .. array_length(p_labels, 1) loop
    insert into public.club_poll_options (post_id, position, label, starts_at) values (post, i - 1, p_labels[i], p_starts[i]);
  end loop;
  return post;
end $$;

create or replace function pg_tmp_vote(p_post uuid, p_label text, p_user uuid)
returns void language sql as $$
  insert into public.club_poll_votes (option_id, post_id, user_id)
  select o.id, p_post, p_user from public.club_poll_options o where o.post_id = p_post and o.label = p_label;
$$;

do $$
declare
  v_city uuid := (select id from public.major_cities limit 1);
  v_maya uuid := tests.create_user('pg_maya');      -- owner, hosts the game
  v_jo uuid := tests.create_user('pg_jordan');      -- picked Sat: told
  v_pri uuid := tests.create_user('pg_priya');      -- picked Sat, already joined
  v_sid uuid := tests.create_user('pg_sid');        -- picked Sat, silenced Maya
  v_ex uuid := tests.create_user('pg_ex');          -- picked Sat, then left the club
  v_cam uuid := tests.create_user('pg_cam');        -- picked Sat, co-host
  v_off uuid := tests.create_user('pg_off');        -- picked Sat, had club polls off
  v_tue uuid := tests.create_user('pg_tue');        -- picked Tue only
  v_club uuid;
  v_post uuid;
  v_sat uuid;
  g uuid;
  g2 uuid;
  n integer;
  v_err text;
  sat timestamptz := date_trunc('hour', now()) + interval '5 days';
begin
  insert into public.clubs (name, created_by, major_city_id) values ('Eastside Sand Social', v_maya, v_city) returning id into v_club;
  insert into public.club_members (club_id, user_id, role)
  select v_club, u, case when u = v_maya then 'owner' else 'member' end
    from unnest(array[v_maya, v_jo, v_pri, v_sid, v_ex, v_cam, v_off, v_tue]) u
  on conflict (club_id, user_id) do update set role = excluded.role;

  v_post := pg_tmp_poll(v_club, v_maya, now() - interval '1 minute',
                        array['Tue · 6:30 PM', 'Sat · 4:00 PM'], array[sat - interval '4 days', sat]);
  perform pg_tmp_vote(v_post, 'Sat · 4:00 PM', u) from unnest(array[v_maya, v_jo, v_pri, v_sid, v_ex, v_cam, v_off]) u;
  perform pg_tmp_vote(v_post, 'Tue · 6:30 PM', v_tue);
  v_sat := (select id from public.club_poll_options where post_id = v_post and label = 'Sat · 4:00 PM');

  g := tests.create_event(v_maya, sat, 120, 12);
  update public.events set club_id = v_club, location = 'Butler Park' where id = g;
  insert into public.event_attendees (event_id, user_id, status) values (g, v_pri, 'attending');
  insert into public.event_cohosts (event_id, user_id, added_by) values (g, v_cam, v_maya);
  insert into public.chat_silences (user_id, silenced_user_id) values (v_sid, v_maya);
  delete from public.club_members where club_id = v_club and user_id = v_ex;
  insert into public.user_settings (user_id, notification_prefs) values (v_off, '{"in_app": {"poll_game": false}}')
  on conflict (user_id) do update set notification_prefs = excluded.notification_prefs;

  perform tests.as_user(v_maya);
  n := public.link_poll_event(v_post, g, v_sat, true);
  reset role;
  perform set_config('t.told', n::text, true);
  perform set_config('t.who', (
    select string_agg(case user_id when v_jo then 'jordan' when v_pri then 'priya' when v_sid then 'sid' when v_ex then 'ex'
                                   when v_cam then 'cam' when v_off then 'off' when v_tue then 'tue' when v_maya then 'maya' end, ',')
      from public.notifications where notification_type = 'poll_game' and data->>'event_id' = g::text), true);
  perform set_config('t.row', (
    select title || ' | ' || body || ' | ' || (data->>'deep_link' = '/event/' || g::text)::text
      from public.notifications where notification_type = 'poll_game' and user_id = v_jo), true);
  perform set_config('t.logged', exists (select 1 from public.game_alert_log where user_id = v_jo and event_id = g)::text, true);
  perform set_config('t.linked', ((select event_id from public.club_polls where post_id = v_post) = g)::text, true);

  -- Again for the same game: nobody twice. A second game from the same poll: nobody.
  perform tests.as_user(v_maya);
  n := public.link_poll_event(v_post, g, v_sat, true);
  reset role;
  perform set_config('t.again', n::text || '/' || (select count(*) from public.notifications where notification_type = 'poll_game')::text, true);
  g2 := tests.create_event(v_maya, sat + interval '1 day', 120, 12);
  update public.events set club_id = v_club where id = g2;
  perform tests.as_user(v_maya);
  n := public.link_poll_event(v_post, g2, v_sat, true);
  reset role;
  perform set_config('t.second', n::text, true);

  -- A member who isn't an owner can't link (or tell anyone).
  perform tests.as_user(v_jo);
  begin perform public.link_poll_event(v_post, g, v_sat, true); v_err := 'none'; exception when others then v_err := sqlstate; end;
  reset role;
  perform set_config('t.member', v_err, true);
end;
$$;

select is(current_setting('t.told'), '1', 'only one voter is told');
select is(current_setting('t.who'), 'jordan', 'the voter for Sat, not the joined, silenced, ex-member, co-host, switched-off or Tue voters, nor the host');
select is(current_setting('t.row'), 'Sat · 4:00 PM won. The game is up | You picked it in Eastside Sand Social''s poll. 11 of 12 spots open. | true',
          'the row says why and links the game');
select is(current_setting('t.logged'), 'true', 'the new game alert will skip the voter (game_alert_log)');
select is(current_setting('t.linked'), 'true', 'the poll is linked to the game');
select is(current_setting('t.again'), '0/1', 'linking the same game again tells nobody twice');
select is(current_setting('t.second'), '0', 'a second game from the same poll tells nobody');
select is(current_setting('t.member'), '42501', 'a member who is not an owner is refused');

-- The time changed in the host form: the voter still hears, told to check the game.
do $$
declare
  v_city uuid := (select id from public.major_cities limit 1);
  v_maya uuid := tests.create_user('pg2_maya');
  v_jo uuid := tests.create_user('pg2_jordan');
  v_club uuid;
  v_post uuid;
  g uuid;
  sat timestamptz := date_trunc('hour', now()) + interval '5 days';
begin
  insert into public.clubs (name, created_by, major_city_id) values ('Zilker Grass', v_maya, v_city) returning id into v_club;
  insert into public.club_members (club_id, user_id, role) values (v_club, v_maya, 'owner'), (v_club, v_jo, 'member')
  on conflict (club_id, user_id) do update set role = excluded.role;
  v_post := pg_tmp_poll(v_club, v_maya, now() - interval '1 minute', array['Sat · 4:00 PM', 'Sun · 9:00 AM'], array[sat, sat + interval '17 hours']);
  perform pg_tmp_vote(v_post, 'Sat · 4:00 PM', v_jo);
  g := tests.create_event(v_maya, sat + interval '1 hour', 120, null);
  update public.events set club_id = v_club where id = g;
  perform tests.as_user(v_maya);
  perform public.link_poll_event(v_post, g, (select id from public.club_poll_options where post_id = v_post and position = 0), true);
  reset role;
  perform set_config('t.moved', (select body from public.notifications where notification_type = 'poll_game' and user_id = v_jo), true);
end;
$$;
select is(current_setting('t.moved'), 'You picked it in Zilker Grass''s poll. The time changed, so check the game.', 'a moved time says so');

-- The poll closes: owners are told once which time won; a tie says so; old or answered polls are not.
do $$
declare
  v_city uuid := (select id from public.major_cities limit 1);
  v_own uuid := tests.create_user('pc_owner');
  v_mem uuid := tests.create_user('pc_member');
  v_a uuid := tests.create_user('pc_a');
  v_club uuid;
  p_won uuid; p_tie uuid; p_old uuid; p_game uuid; p_open uuid;
  sat timestamptz := now() + interval '5 days';
  g uuid;
begin
  insert into public.clubs (name, created_by, major_city_id) values ('Close Club', v_own, v_city) returning id into v_club;
  insert into public.club_members (club_id, user_id, role) values (v_club, v_own, 'owner'), (v_club, v_mem, 'member'), (v_club, v_a, 'member')
  on conflict (club_id, user_id) do update set role = excluded.role;
  p_won := pg_tmp_poll(v_club, v_own, now() - interval '5 minutes', array['Tue · 6:30 PM', 'Sat · 4:00 PM'], array[sat, sat + interval '1 day']);
  perform pg_tmp_vote(p_won, 'Sat · 4:00 PM', v_mem); perform pg_tmp_vote(p_won, 'Sat · 4:00 PM', v_a); perform pg_tmp_vote(p_won, 'Tue · 6:30 PM', v_a);
  p_tie := pg_tmp_poll(v_club, v_own, now() - interval '5 minutes', array['Tue · 6:30 PM', 'Sat · 4:00 PM'], array[sat, sat + interval '1 day']);
  perform pg_tmp_vote(p_tie, 'Sat · 4:00 PM', v_mem); perform pg_tmp_vote(p_tie, 'Tue · 6:30 PM', v_a);
  p_old := pg_tmp_poll(v_club, v_own, now() - interval '3 days', array['Tue · 6:30 PM', 'Sat · 4:00 PM'], array[sat, sat + interval '1 day']);
  p_game := pg_tmp_poll(v_club, v_own, now() - interval '5 minutes', array['Tue · 6:30 PM', 'Sat · 4:00 PM'], array[sat, sat + interval '1 day']);
  g := tests.create_event(v_own, sat, 120, 12);
  update public.club_polls set event_id = g where post_id = p_game;
  p_open := pg_tmp_poll(v_club, v_own, now() + interval '1 day', array['Tue · 6:30 PM', 'Sat · 4:00 PM'], array[sat, sat + interval '1 day']);

  perform public.notify_closed_polls();
  perform public.notify_closed_polls();
  perform set_config('t.closed', (
    select string_agg(title || ' / ' || body, ' | ' order by title)
      from public.notifications where notification_type = 'club_poll_closed' and user_id = v_own), true);
  perform set_config('t.members', (select count(*) from public.notifications where notification_type = 'club_poll_closed' and user_id in (v_mem, v_a))::text, true);
  perform set_config('t.marked', (
    select string_agg(case post_id when p_won then 'won' when p_tie then 'tie' when p_old then 'old' when p_game then 'game' when p_open then 'open' end
                      || '=' || (closed_notified_at is not null)::text, ',' order by closes_at, post_id::text)
      from public.club_polls where post_id in (p_won, p_tie, p_old, p_game)
        or post_id = p_open), true);
end;
$$;
select is(current_setting('t.closed'),
          'Your poll closed: Sat · 4:00 PM won / 2 of 2 picked it. Post the game so they can join. | Your poll closed: Tue · 6:30 PM and Sat · 4:00 PM tied / 1 of 2 picked it. Post the game so they can join.',
          'owners hear once per closed poll: the winner, or the tie; not for an old poll or one that has its game');
select is(current_setting('t.members'), '0', 'members are not told the poll closed');
select matches(current_setting('t.marked'), '^old=true,(won|tie|game)=true,(won|tie|game)=true,(won|tie|game)=true,open=false$', 'closed polls are marked so they are told once; an open poll is not');

-- Older app builds call the two-argument version: it links and tells nobody.
select is((select count(*)::int from pg_proc where proname = 'link_poll_event' and pronargs = 2), 1, 'the two-argument link_poll_event still exists');

select * from finish();
rollback;
