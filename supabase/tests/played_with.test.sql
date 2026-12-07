-- #442: get_played_with lists people from the caller's finished games, never friends, silenced
-- people, no-shows, the caller, or people from games the caller didn't attend; guests can't call it.
begin;
select plan(8);

do $$
declare
  v_me uuid := tests.create_user('pw_me');
  v_ana uuid := tests.create_user('pw_ana');
  v_bo uuid := tests.create_user('pw_bo');
  v_cy uuid := tests.create_user('pw_cy');
  v_di uuid := tests.create_user('pw_di');
  v_ed uuid := tests.create_user('pw_ed');
  v_g1 uuid := tests.create_event(v_ana, now() - interval '10 days', 120, 12);
  v_g2 uuid := tests.create_event(v_ana, now() - interval '3 days', 120, 12);
  v_later uuid := tests.create_event(v_ana, now() + interval '2 days', 120, 12);
  v_other uuid := tests.create_event(v_ana, now() - interval '5 days', 120, 12);
  v_rows jsonb;
begin
  insert into public.event_attendees (event_id, user_id, status, joined_at) values
    (v_g1, v_me, 'attending', now() - interval '11 days'),
    (v_g1, v_ana, 'attending', now() - interval '11 days'),
    (v_g1, v_bo, 'attending', now() - interval '11 days'),
    (v_g2, v_me, 'attending', now() - interval '4 days'),
    (v_g2, v_ana, 'attending', now() - interval '4 days'),
    (v_g2, v_cy, 'attending', now() - interval '4 days'),
    (v_later, v_me, 'attending', now()),
    (v_later, v_di, 'attending', now()),
    (v_other, v_ed, 'attending', now() - interval '6 days');
  -- The way set_no_show() writes it: the guard trigger only lets the flag through with this on.
  perform set_config('vteam.no_show', 'on', true);
  update public.event_attendees set no_show = true where event_id = v_g2 and user_id = v_cy;
  perform set_config('vteam.no_show', 'off', true);
  insert into public.friend_requests (requester_id, addressee_id) values (v_me, v_bo);
  insert into public.friendships (user_id, friend_id) values (v_me, v_ed), (v_ed, v_me);

  perform tests.as_user(v_me);
  select coalesce(jsonb_agg(to_jsonb(r)), '[]') into v_rows from public.get_played_with() r;
  perform set_config('t.names', (select string_agg(x->>'first_name', ',' order by (x->>'games_together')::int desc, x->>'first_name') from jsonb_array_elements(v_rows) x), true);
  perform set_config('t.ana_games', (select x->>'games_together' from jsonb_array_elements(v_rows) x where x->>'first_name' = 'pw_ana'), true);
  perform set_config('t.bo_pending', (select x->>'request_pending' from jsonb_array_elements(v_rows) x where x->>'first_name' = 'pw_bo'), true);
  select coalesce(jsonb_agg(to_jsonb(r)), '[]') into v_rows from public.get_played_with(v_g2) r;
  perform set_config('t.one_game', (select string_agg(x->>'first_name', ',') from jsonb_array_elements(v_rows) x), true);
  perform set_config('t.not_mine', (select count(*)::text from public.get_played_with(v_other)), true);
  reset role;

  insert into public.chat_silences (user_id, silenced_user_id) values (v_ana, v_me);
  perform tests.as_user(v_me);
  perform set_config('t.silenced', (select string_agg(first_name, ',') from public.get_played_with()), true);
  reset role;
end;
$$;

select is(current_setting('t.names'), 'pw_ana,pw_bo', 'people from my finished games, most games first; no no-shows, future games, friends or me');
select is(current_setting('t.ana_games'), '2', 'counts games together');
select is(current_setting('t.bo_pending'), 'true', 'a request I sent shows as pending');
select is(current_setting('t.one_game'), 'pw_ana', 'one game: only its players');
select is(current_setting('t.not_mine'), '0', 'a game I did not attend lists nobody');
select is(current_setting('t.silenced'), 'pw_bo', 'someone who silenced me is left out');
select ok(not has_function_privilege('anon', 'public.get_played_with(uuid, int, int)', 'execute'), 'guests cannot call it');
select ok(has_function_privilege('authenticated', 'public.get_played_with(uuid, int, int)', 'execute'), 'signed-in players can');

select * from finish();
rollback;
