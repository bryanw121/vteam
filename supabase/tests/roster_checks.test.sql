-- Every spot says how it was filled, and the alerts watch the rosters (Dec 9 2026). On Dec 8 two
-- people who never opened vteam were put in a game and nothing noticed. joined_via is set by the
-- database (self / added / rejoined / unknown), a player's own request can't put someone else in, and
-- roster_problems() (part of health_problems(), so of the phone and email alerts) reports a game
-- over its limit, a player in a paid game without paying, and a spot filled by an unknown way.
begin;
select plan(12);

do $$
declare
  v_host uuid := tests.create_user('rc_host');
  v_amy uuid := tests.create_user('rc_amy');
  v_bo uuid := tests.create_user('rc_bo');
  v_cy uuid := tests.create_user('rc_cy');
  v_store uuid; g_clean uuid; g_odd uuid; g_full uuid; g_paid uuid; g_rejoin uuid; v_state text;
begin
  v_store := public.save_payment_store(v_host, null, 'Roster Store', 'rosterstore.example.com', 'key-roster-store-0000000000');
  g_clean := tests.create_event(v_host, now() + interval '1 day');
  g_odd := tests.create_event(v_host, now() + interval '1 day');
  g_full := tests.create_event(v_host, now() + interval '1 day', 120, 1);
  g_paid := tests.paid_game(v_host, v_store, now() + interval '1 day');
  g_rejoin := tests.paid_game(v_host, v_store, now() + interval '1 day');
  update public.events set title = 'RC clean' where id = g_clean;
  update public.events set title = 'RC odd' where id = g_odd;
  update public.events set title = 'RC full' where id = g_full;
  update public.events set title = 'RC paid' where id = g_paid;
  update public.events set title = 'RC rejoin' where id = g_rejoin;

  -- ── A player's own Join: 'self' ──
  perform tests.as_user(v_amy);
  insert into public.event_attendees (event_id, user_id) values (g_clean, v_amy);
  -- …and a player's own request can't put someone else in
  begin
    insert into public.event_attendees (event_id, user_id) values (g_clean, v_bo);
    v_state := 'inserted';
  exception when others then v_state := sqlstate;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('t.self', (select joined_via from public.event_attendees where event_id = g_clean and user_id = v_amy), true);
  perform set_config('t.other_refused', v_state, true);

  -- ── Added by another player: 'added' ──
  insert into public.event_attendees (event_id, user_id, added_by) values (g_clean, v_bo, v_amy);
  perform set_config('t.added', (select joined_via from public.event_attendees where event_id = g_clean and user_id = v_bo), true);

  -- ── Server-side, no join and no payment: 'unknown', and it can't be relabelled ──
  insert into public.event_attendees (event_id, user_id) values (g_odd, v_cy);
  perform set_config('t.unknown', (select joined_via from public.event_attendees where event_id = g_odd and user_id = v_cy), true);
  update public.event_attendees set joined_via = 'self' where event_id = g_odd and user_id = v_cy;
  perform set_config('t.kept', (select joined_via from public.event_attendees where event_id = g_odd and user_id = v_cy), true);

  -- ── Joined, paid, then back in after the spot went: 'rejoined' ──
  perform tests.join_and_pay(g_rejoin, v_amy, 'rc-1');
  delete from public.event_attendees where event_id = g_rejoin and user_id = v_amy;
  perform public.admit_paid_player(g_rejoin, v_amy);
  perform set_config('t.paid', (select joined_via from public.event_attendees where event_id = g_rejoin and user_id = v_amy), true);

  -- ── A game over its limit ──
  insert into public.event_attendees (event_id, user_id) values (g_full, v_amy), (g_full, v_bo);
  update public.event_attendees set status = 'attending' where event_id = g_full;

  -- ── In a paid game with no payment and no open hold ──
  insert into public.event_attendees (event_id, user_id) values (g_paid, v_bo);
  update public.event_payment_holds set released_at = now() where event_id = g_paid and user_id = v_bo;
end;
$$;

select is(current_setting('t.self'), 'self', 'a player''s own join is recorded as self');
select is(current_setting('t.other_refused'), '42501', 'a player''s own request can''t put someone else in a game');
select is(current_setting('t.added'), 'added', 'a player added by someone is recorded as added');
select is(current_setting('t.unknown'), 'unknown', 'a server-side spot with no join or payment is recorded as unknown');
select is(current_setting('t.kept'), 'unknown', 'how someone got in can''t be changed afterwards');
select is(current_setting('t.paid'), 'rejoined', 'a player who joined and paid, then got back in, is recorded as rejoined');

select ok(exists (select 1 from public.roster_problems() where check_name like 'roster unknown join: RC odd,%'),
  'a spot filled by an unknown way is reported');
select ok(exists (select 1 from public.roster_problems() where check_name like 'roster over limit: RC full,%' and detail = '2 going, limit 1'),
  'a game over its limit is reported');
select ok(exists (select 1 from public.roster_problems() where check_name like 'roster unpaid: RC paid,%'),
  'a player in a paid game with no payment is reported');
select ok(not exists (select 1 from public.roster_problems() where check_name like '%RC clean,%'),
  'a game where everyone joined or was added reports nothing');
select ok(not exists (select 1 from public.roster_problems() where check_name like 'roster unpaid: RC rejoin,%'),
  'a player who paid is not reported as unpaid');
select ok(exists (select 1 from public.health_problems(false) where check_name like 'roster over limit: RC full,%'),
  'roster problems reach the phone and email alerts');

select * from finish();
rollback;
