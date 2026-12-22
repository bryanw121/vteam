-- Deleting an account works whoever you are, and takes nothing from anyone else (Dec 21 2026).
-- Someone who had played on a friend's team pass could never delete theirs: return_team_spot told
-- the player being deleted, the notification had no profile to point at, and everything rolled back.
-- Nothing ran delete_account to the end in a test. Every kind of player does here.
begin;
select plan(20);

/** Preview, then delete, as the delete-account function does. 'deleted' or what went wrong. */
create or replace function pg_temp.del(p_user uuid) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);   -- the function calls it as the server, nobody signed in
  perform public.delete_account(p_user, md5(public.account_deletion_plan(p_user)::text));
  if exists (select 1 from public.profiles where id = p_user) then return 'still there'; end if;
  return 'deleted';
exception when others then return sqlstate || ': ' || sqlerrm;
end;
$$;
-- Read what a deletion left behind in its own statement: one that deletes and counts sees the rows from before.
create or replace function pg_temp.keep(k text, v text) returns void language sql as $$ select set_config('t.' || k, v, true) $$;
create or replace function pg_temp.told(p_event uuid, p_user uuid, p_type text) returns text language sql as $$
  select count(*)::text from public.notifications
   where user_id = p_user and notification_type = p_type and data->>'event_id' = p_event::text
$$;
/** Amy's paid team pass (3 spots) in a game of `p_host`'s, with Bo on one of the spots. */
create or replace function pg_temp.team_game(p_host uuid, p_store uuid, p_amy uuid, p_bo uuid, p_at timestamptz, p_order text)
returns uuid language plpgsql as $$
declare g uuid := tests.paid_game(p_host, p_store, now() + interval '3 days'); v_hold uuid; v_spot uuid;
begin
  perform tests.as_user(p_host);
  perform public.set_event_team_pass(g, p_store, 'team-3', null, 'https://example.com/team', 'Team Pass', 3300, 3);
  reset role;
  perform tests.as_user(p_amy);
  perform public.join_with_team_pass(g, '{}');
  reset role;
  select id into v_hold from public.event_payment_holds where event_id = g and user_id = p_amy;
  perform public.record_payment_matches(p_store, jsonb_build_array(jsonb_build_object('holdId', v_hold, 'orderId', p_order, 'lineItemId', p_order || '-1', 'amountCents', 3300)), '[]');
  insert into public.friendships (user_id, friend_id) values (p_amy, p_bo), (p_bo, p_amy) on conflict do nothing;
  select id into v_spot from public.event_guests where pass_hold_id = v_hold limit 1;
  perform tests.as_user(p_amy);
  perform public.set_team_spot_player(v_spot, p_bo);
  reset role;
  -- The game's own time: played already, or still ahead.
  update public.events set event_date = p_at at time zone 'utc' where id = g;
  delete from public.notifications where user_id in (p_amy, p_bo);
  return g;
end;
$$;

do $$
declare
  v_host uuid := tests.create_user('ad_host');
  v_amy uuid; v_bo uuid; v_cy uuid; v_own uuid; v_store uuid; v_club uuid; v_club2 uuid; v_city uuid;
  g uuid; g2 uuid; v_t uuid; v_team uuid;
  past timestamptz := now() - interval '7 days';
  soon timestamptz := now() + interval '3 days';
begin
  v_store := public.save_payment_store(v_host, null, 'Deletion Store', 'deletion.example.com', 'key-account-deletion-000000000');

  -- A plain player: joined, waitlisted, brought a +1, gave and got cheers, chats settings, friends.
  v_amy := tests.create_user('ad_amy'); v_bo := tests.create_user('ad_bo');
  g := tests.create_event(v_host, past);
  insert into public.event_attendees (event_id, user_id) values (g, v_amy), (g, v_bo);
  insert into public.event_guests (event_id, added_by, first_name, last_name) values (g, v_amy, 'Sam', 'Plus');
  insert into public.cheers (event_id, giver_id, receiver_id, cheer_type) values (g, v_amy, v_bo, 'mvp'), (g, v_bo, v_amy, 'mvp');
  insert into public.event_comments (event_id, user_id, body) values (g, v_amy, 'Good games');
  insert into public.friendships (user_id, friend_id) values (v_amy, v_bo), (v_bo, v_amy);
  insert into public.chat_silences (user_id, silenced_user_id) values (v_amy, v_host);
  g2 := tests.create_event(v_host, now() + interval '5 hours');
  insert into public.event_attendees (event_id, user_id) values (g2, v_amy);
  perform pg_temp.keep('player', pg_temp.del(v_amy));
  perform pg_temp.keep('player_cheers', (select count(*)::text from public.cheers where event_id = g and receiver_id = v_bo and giver_id is null));
  perform pg_temp.keep('player_host_told', pg_temp.told(g2, v_host, 'late_dropout'));

  -- A player on someone's team pass, game already played (the bug), and still ahead.
  v_amy := tests.create_user('ad_amy'); v_bo := tests.create_user('ad_bo'); v_cy := tests.create_user('ad_cy');
  g := pg_temp.team_game(v_host, v_store, v_amy, v_bo, past, 'ad-1');
  perform pg_temp.keep('mate_past', pg_temp.del(v_bo) || ' ' || tests.roster_status(g, v_amy));
  g := pg_temp.team_game(v_host, v_store, v_amy, v_cy, soon, 'ad-2');
  perform pg_temp.keep('mate_soon', pg_temp.del(v_cy));
  perform pg_temp.keep('mate_soon', current_setting('t.mate_soon') || ' ' || (select count(*) from public.event_guests where event_id = g and added_by = v_amy and first_name = 'Open spot'));

  -- The pass holder: a teammate keeps the game they played, and loses (and hears about) one still ahead.
  v_bo := tests.create_user('ad_bo');
  g := pg_temp.team_game(v_host, v_store, v_amy, v_bo, past, 'ad-3');
  g2 := pg_temp.team_game(v_host, v_store, v_amy, v_bo, soon, 'ad-4');
  perform pg_temp.keep('holder', pg_temp.del(v_amy));
  perform pg_temp.keep('holder_past', tests.roster_status(g, v_bo) || ' ' || pg_temp.told(g, v_bo, 'removed_from_game'));
  perform pg_temp.keep('holder_soon', tests.roster_status(g2, v_bo) || ' ' || pg_temp.told(g2, v_bo, 'removed_from_game'));

  -- A player who paid (past and upcoming), one with a refund request open, and one with credit.
  v_amy := tests.create_user('ad_amy');
  g := tests.paid_game(v_host, v_store, soon);
  perform tests.join_and_pay(g, v_amy, 'ad-5');
  g2 := tests.paid_game(v_host, v_store, soon);
  perform tests.join_and_pay(g2, v_amy, 'ad-6');
  update public.events set event_date = past at time zone 'utc' where id = g2;
  perform pg_temp.keep('paid', pg_temp.del(v_amy));
  v_amy := tests.create_user('ad_amy');
  g := tests.paid_game(v_host, v_store, soon);
  perform tests.join_and_pay(g, v_amy, 'ad-7');
  perform tests.as_user(v_amy);
  perform public.leave_paid_game(g, 'credit');
  reset role;
  perform pg_temp.keep('credit', tests.credits(v_amy, v_store) || ' ' || pg_temp.del(v_amy));

  -- Captain of a tournament team (set up by the server: no signed-in player).
  perform set_config('request.jwt.claims', '', true);
  v_amy := tests.create_user('ad_amy'); v_bo := tests.create_user('ad_bo');
  insert into public.tournaments (title, created_by, start_date, status, format) values ('Deletion Cup', v_host, soon, 'published', 'pool_play') returning id into v_t;
  insert into public.tournament_teams (tournament_id, name, captain_user_id) values (v_t, 'Aces', v_amy) returning id into v_team;
  insert into public.tournament_team_members (team_id, user_id, is_captain) values (v_team, v_amy, true), (v_team, v_bo, false) on conflict do nothing;
  perform pg_temp.keep('captain', pg_temp.del(v_amy));
  perform pg_temp.keep('captain', current_setting('t.captain') || ' ' || (select (captain_user_id = v_bo)::text from public.tournament_teams where id = v_team));

  -- Club owner: alone (the club goes, its games stay), and with another owner (handed over).
  v_own := tests.create_user('ad_own'); v_bo := tests.create_user('ad_bo');
  select id into v_city from public.major_cities limit 1;
  insert into public.clubs (name, created_by, major_city_id) values ('Deletion Club', v_own, v_city) returning id into v_club;
  insert into public.clubs (name, created_by, major_city_id) values ('Deletion Club Two', v_own, v_city) returning id into v_club2;
  insert into public.club_members (club_id, user_id, role) values (v_club, v_bo, 'member'), (v_club2, v_bo, 'owner') on conflict do nothing;
  g := tests.create_event(v_own, past);
  update public.events set club_id = v_club where id = g;
  insert into public.event_attendees (event_id, user_id) values (g, v_bo);
  perform pg_temp.keep('owner', pg_temp.del(v_own));
  perform pg_temp.keep('owner', current_setting('t.owner') || ' ' || (select count(*) from public.clubs where id = v_club)
    || ' ' || (select (created_by = v_bo)::text from public.clubs where id = v_club2));
  perform pg_temp.keep('owner_game', tests.roster_status(g, v_bo));

  -- Host: an upcoming game is called off and its players told; one with a co-host is handed over;
  -- a played one stays; games they co-host stay.
  v_own := tests.create_user('ad_own'); v_bo := tests.create_user('ad_bo'); v_cy := tests.create_user('ad_cy');
  g := tests.create_event(v_own, soon);
  insert into public.event_attendees (event_id, user_id) values (g, v_own), (g, v_bo);
  perform pg_temp.keep('host_g', g::text);
  g2 := tests.create_event(v_own, soon);
  insert into public.event_cohosts (event_id, user_id, added_by) values (g2, v_cy, v_own);
  perform pg_temp.keep('host_g2', g2::text);
  insert into public.event_attendees (event_id, user_id) values (g2, v_bo);
  perform pg_temp.keep('host', pg_temp.del(v_own));
  perform pg_temp.keep('host_cancelled', (select (cancelled_at is not null)::text from public.events where id = g) || ' ' || pg_temp.told(g, v_bo, 'event_cancelled'));
  perform pg_temp.keep('host_handed', (select (created_by = v_cy and cancelled_at is null)::text from public.events where id = g2) || ' ' || tests.roster_status(g2, v_bo));

  -- Host of an upcoming paid game (the club's store belongs to someone else, so credits have a home).
  v_own := tests.create_user('ad_own');
  g := tests.paid_game(v_own, v_store, soon);
  perform tests.join_and_pay(g, v_bo, 'ad-8');
  perform pg_temp.keep('paid_host', pg_temp.del(v_own) || ' ' || tests.credits(v_bo, v_store) || ' ' || pg_temp.told(g, v_bo, 'refund_resolved'));
end;
$$;

select is(current_setting('t.player'), 'deleted', 'a plain player can delete their account');
select is(current_setting('t.player_cheers'), '1', 'cheers they gave stay with the player who got them');
select is(current_setting('t.player_host_told'), '1', 'the host of a game in 5 hours hears the spot opened');
select is(current_setting('t.mate_past'), 'deleted attending', 'a player who played on a friend''s team pass can delete theirs');
select is(current_setting('t.mate_soon'), 'deleted 2', 'before the game, their spot goes back to the team');
select is(current_setting('t.holder'), 'deleted', 'a pass holder can delete theirs');
select is(current_setting('t.holder_past'), 'attending 0', 'their teammate keeps the game they played, and hears nothing');
select is(current_setting('t.holder_soon'), 'out 1', 'their teammate hears the team''s spots in an upcoming game are gone');
select is(current_setting('t.paid'), 'deleted', 'a player who paid can delete theirs');
select is(current_setting('t.credit'), '1 deleted', 'a player with credit can delete theirs');
select is(current_setting('t.captain'), 'deleted true', 'a captain can: the next player leads the team');
select is(current_setting('t.owner'), 'deleted 0 true', 'a club owner can: a club goes, or to its other owner');
select is(current_setting('t.owner_game'), 'attending', 'the club''s played games stay with their players');
select is(current_setting('t.host'), 'deleted', 'a host can delete theirs');
select is(current_setting('t.host_cancelled'), 'true 1', 'their upcoming game is called off and players told');
select is(current_setting('t.host_handed'), 'true attending', 'one with a co-host is handed over');
select is(current_setting('t.paid_host'), 'deleted 1 1', 'an upcoming paid game: its players are credited and told');

-- Every trigger that runs while rows are deleted and writes a notification must cope with the person
-- being the one deleted: add it here with a case above. (return_team_spot didn't.)
select is(
  (select string_agg(distinct p.proname, ',' order by p.proname)
     from pg_trigger t join pg_proc p on p.oid = t.tgfoid join pg_class c on c.oid = t.tgrelid
    where not t.tgisinternal and c.relnamespace = 'public'::regnamespace
      and (t.tgtype & 8) = 8 and p.prosrc ~* 'insert into (public\.)?notifications'),
  'notify_host_on_late_dropout,return_team_spot',
  'triggers that notify on a delete are each covered above');
select is(
  (select count(*)::int from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.conrelid = 'public.notifications'::regclass and a.attname = 'user_id' and c.confdeltype = 'c'),
  1, 'notifications go with their player');
select ok(not has_function_privilege('authenticated', 'public.delete_account(uuid, text)', 'execute'), 'only the server deletes accounts');
select * from finish();
rollback;
