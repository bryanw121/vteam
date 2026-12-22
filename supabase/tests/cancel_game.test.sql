-- Calling off a game (Dec 21 2026): "Delete game" used to erase the row, so nobody was told and paid
-- spots vanished without a credit or a refund request. Now a game anyone else is on is cancelled
-- (kept, players told, paid spots settled); only a game nobody else is on is really deleted; a game
-- that has started stays in its players' history. App builds that still send a plain DELETE get the same.
begin;
select plan(38);

/** What the host's app gets back: 'cancelled', 'deleted', or the error code. */
create or replace function pg_temp.cancel(p_event uuid, p_as uuid) returns text language plpgsql as $$
declare v text;
begin
  perform tests.as_user(p_as);
  begin v := public.cancel_event(p_event); exception when others then v := sqlstate; end;
  reset role;
  return v;
end;
$$;
/** An older app build: a plain DELETE on the row. 'ok' or the error code. */
create or replace function pg_temp.old_delete(p_events uuid[], p_as uuid) returns text language plpgsql as $$
declare v text := 'ok';
begin
  perform tests.as_user(p_as);
  begin delete from public.events where id = any(p_events); exception when others then v := sqlstate; end;
  reset role;
  return v;
end;
$$;
/** 'gone', 'cancelled' or 'on'. */
create or replace function pg_temp.state(p_event uuid) returns text language sql as $$
  select coalesce((select case when cancelled_at is null then 'on' else 'cancelled' end from public.events where id = p_event), 'gone')
$$;
create or replace function pg_temp.told(p_event uuid, p_user uuid, p_type text default 'event_cancelled') returns text language sql as $$
  select count(*)::text from public.notifications
   where user_id = p_user and notification_type = p_type and data->>'event_id' = p_event::text
$$;
create or replace function pg_temp.keep(k text, v text) returns void language sql as $$ select set_config('t.' || k, v, true) $$;

do $$
declare
  v_host uuid := tests.create_user('cg_host');
  v_co   uuid := tests.create_user('cg_co');
  v_amy  uuid := tests.create_user('cg_amy');
  v_bo   uuid := tests.create_user('cg_bo');
  v_cy   uuid := tests.create_user('cg_cy');
  v_far  uuid := tests.create_user('cg_far');
  v_store uuid; v_club uuid; v_city uuid; g uuid; g2 uuid; v_hold uuid; v_spot uuid; v_err text;
  soon timestamptz := now() + interval '3 days';
begin
  -- ── Nobody else on it: really deleted ──
  g := tests.create_event(v_host, soon);
  insert into public.event_attendees (event_id, user_id) values (g, v_host);
  insert into public.event_guests (event_id, added_by, first_name, last_name, status) values (g, v_host, 'Sam', 'Plus', 'attending');
  perform pg_temp.keep('solo', pg_temp.cancel(g, v_host) || ' ' || pg_temp.state(g));
  perform pg_temp.keep('solo_again', pg_temp.cancel(g, v_host));

  -- ── Joined, waitlisted, asked to join, a +1 on VTeam, a co-host, someone's guest: all told ──
  g := tests.create_event(v_host, soon, 120, null);
  insert into public.event_attendees (event_id, user_id, status) values (g, v_host, 'attending'), (g, v_amy, 'attending'), (g, v_bo, 'waitlisted'), (g, v_cy, 'requested');
  insert into public.event_attendees (event_id, user_id, status, added_by) values (g, v_far, 'attending', v_amy);
  insert into public.event_cohosts (event_id, user_id, added_by) values (g, v_co, v_host);
  perform pg_temp.keep('joined', pg_temp.cancel(g, v_host) || ' ' || pg_temp.state(g));
  perform pg_temp.keep('joined_told', pg_temp.told(g, v_amy) || pg_temp.told(g, v_bo) || pg_temp.told(g, v_cy) || pg_temp.told(g, v_far) || pg_temp.told(g, v_co));
  perform pg_temp.keep('joined_host', pg_temp.told(g, v_host));
  perform pg_temp.keep('joined_kept', tests.roster_status(g, v_amy));
  perform pg_temp.keep('again', pg_temp.cancel(g, v_host) || ' ' || pg_temp.told(g, v_amy));
  perform pg_temp.keep('old_again', pg_temp.old_delete(array[g], v_host) || ' ' || pg_temp.state(g) || ' ' || pg_temp.told(g, v_amy));

  -- ── A called-off game takes nobody new, from any app build ──
  g2 := tests.create_event(v_host, soon);
  insert into public.event_attendees (event_id, user_id) values (g2, v_amy);
  perform pg_temp.cancel(g2, v_host);
  perform tests.as_user(v_bo);
  begin insert into public.event_attendees (event_id, user_id) values (g2, v_bo); v_err := 'joined'; exception when others then v_err := sqlstate; end;
  reset role;
  perform pg_temp.keep('late_join', v_err || ' ' || tests.roster_status(g2, v_bo));
  perform tests.as_user(v_amy);
  begin insert into public.event_guests (event_id, added_by, first_name, last_name) values (g2, v_amy, 'Late', 'Guest'); v_err := 'added'; exception when others then v_err := sqlstate; end;
  perform pg_temp.keep('late_guest', v_err);
  delete from public.event_attendees where event_id = g2 and user_id = v_amy;
  reset role;
  perform pg_temp.keep('leave_after', tests.roster_status(g2, v_amy));

  -- ── Each kind of involvement alone is enough to keep the game ──
  g := tests.create_event(v_host, soon);
  insert into public.event_attendees (event_id, user_id, status) values (g, v_bo, 'waitlisted');
  perform pg_temp.keep('only_waitlist', pg_temp.cancel(g, v_host) || ' ' || pg_temp.told(g, v_bo));
  g := tests.create_event(v_host, soon);
  insert into public.event_attendees (event_id, user_id, status) values (g, v_cy, 'requested');
  perform pg_temp.keep('only_request', pg_temp.cancel(g, v_host) || ' ' || pg_temp.told(g, v_cy));
  g := tests.create_event(v_host, soon);
  insert into public.event_guests (event_id, added_by, first_name, last_name, status) values (g, v_amy, 'Lee', 'Plus', 'attending');
  perform pg_temp.keep('only_guest', pg_temp.cancel(g, v_host) || ' ' || pg_temp.told(g, v_amy));
  g := tests.create_event(v_host, soon);
  insert into public.event_cohosts (event_id, user_id, added_by) values (g, v_co, v_host);
  perform pg_temp.keep('only_cohost', pg_temp.cancel(g, v_host) || ' ' || pg_temp.told(g, v_co));

  -- ── Paid ──
  v_store := public.save_payment_store(v_host, null, 'Cancel Store', 'cancel.example.com', 'key-cancel-game-0000000000000');
  g := tests.paid_game(v_host, v_store, soon);
  perform tests.join_and_pay(g, v_amy, 'cg-1');
  insert into public.event_attendees (event_id, user_id) values (g, v_bo);   -- holding a spot, not paid yet
  perform pg_temp.keep('paid', pg_temp.cancel(g, v_host) || ' ' || tests.credits(v_amy, v_store) || ' ' || tests.credits(v_bo, v_store));
  perform pg_temp.keep('paid_told', pg_temp.told(g, v_amy, 'refund_resolved') || pg_temp.told(g, v_bo, 'refund_resolved'));
  perform pg_temp.keep('unpaid_released', (select (released_at is not null)::text from public.event_payment_holds where event_id = g and user_id = v_bo));
  perform pg_temp.keep('paid_twice', pg_temp.cancel(g, v_host) || ' ' || tests.credits(v_amy, v_store));
  perform pg_temp.keep('order_kept', (select count(*)::text from public.payment_order_items where store_id = v_store and order_id = 'cg-1'));
  -- Bo's payment lands after the game was called off: a credit too, not a spot.
  select id into v_hold from public.event_payment_holds where event_id = g and user_id = v_bo;
  perform public.record_payment_matches(v_store, jsonb_build_array(jsonb_build_object('holdId', v_hold, 'orderId', 'cg-late', 'lineItemId', 'cg-late-1', 'amountCents', 1200)), '[]');
  perform pg_temp.keep('late_payment', tests.credits(v_bo, v_store)::text);

  -- The only trace is a hold whose player left with a payment on its way: still not deleted.
  g := tests.paid_game(v_host, v_store, soon);
  insert into public.event_attendees (event_id, user_id) values (g, v_cy);
  perform tests.as_user(v_cy);
  delete from public.event_attendees where event_id = g and user_id = v_cy;
  reset role;
  perform pg_temp.keep('only_hold', tests.roster_status(g, v_cy) || ' ' || pg_temp.cancel(g, v_host) || ' ' || pg_temp.state(g));

  -- ── A team pass: a credit for every spot, and the teammate hears too ──
  g := tests.paid_game(v_host, v_store, soon, 1200, 12);
  perform tests.as_user(v_host);
  perform public.set_event_team_pass(g, v_store, 'team-3', null, 'https://example.com/team', 'Team Pass', 3300, 3);
  reset role;
  perform tests.as_user(v_far);
  perform public.join_with_team_pass(g, '{}');
  reset role;
  select id into v_hold from public.event_payment_holds where event_id = g and user_id = v_far;
  perform public.record_payment_matches(v_store, jsonb_build_array(jsonb_build_object('holdId', v_hold, 'orderId', 'cg-team', 'lineItemId', 'cg-team-1', 'amountCents', 3300)), '[]');
  insert into public.friendships (user_id, friend_id) values (v_far, v_cy), (v_cy, v_far) on conflict do nothing;
  select id into v_spot from public.event_guests where pass_hold_id = v_hold limit 1;
  perform tests.as_user(v_far);
  perform public.set_team_spot_player(v_spot, v_cy);
  reset role;
  perform pg_temp.keep('team', pg_temp.cancel(g, v_host) || ' ' || tests.credits(v_far, v_store));
  perform pg_temp.keep('team_told', pg_temp.told(g, v_far) || pg_temp.told(g, v_cy) || pg_temp.told(g, v_cy, 'removed_from_game'));

  -- ── A paid tournament: a refund request to the organizer, no credit ──
  g := tests.paid_game(v_host, v_store, soon, 4000, 12, array['Tournament']);
  perform tests.join_and_pay(g, v_co, 'cg-t', 4000);
  v_err := pg_temp.cancel(g, v_host);   -- first: one statement that cancels and counts sees the rows from before
  perform pg_temp.keep('tournament', v_err || ' ' || tests.credits(v_co, v_store) || ' '
    || (select count(*) from public.payment_refund_requests where event_id = g and user_id = v_co and amount_cents = 4000)
    || ' ' || pg_temp.told(g, v_host, 'refund_request'));

  -- ── An older app build sends a plain DELETE: the same rules ──
  g := tests.paid_game(v_host, v_store, soon);
  perform tests.join_and_pay(g, v_amy, 'cg-old');
  g2 := tests.create_event(v_host, soon);
  perform pg_temp.keep('old', pg_temp.old_delete(array[g, g2], v_host) || ' ' || pg_temp.state(g) || ' ' || pg_temp.state(g2));
  perform pg_temp.keep('old_told', pg_temp.told(g, v_amy) || pg_temp.told(g, v_amy, 'refund_resolved') || ' ' || tests.credits(v_amy, v_store));

  -- ── Someone else's game ──
  g := tests.create_event(v_host, soon);
  insert into public.event_attendees (event_id, user_id) values (g, v_amy);
  perform pg_temp.keep('stranger', pg_temp.cancel(g, v_bo) || ' ' || pg_temp.cancel(g, v_amy) || ' ' || pg_temp.old_delete(array[g], v_bo) || ' ' || pg_temp.state(g) || ' ' || pg_temp.told(g, v_amy));

  -- ── A game that has started stays in its players' history ──
  g := tests.create_event(v_host, now() - interval '7 days');
  insert into public.event_attendees (event_id, user_id, joined_at) values (g, v_amy, now() - interval '8 days'), (g, v_host, now() - interval '8 days');
  insert into public.cheers (event_id, giver_id, receiver_id, cheer_type) values (g, v_amy, v_host, 'mvp');
  perform pg_temp.keep('played', pg_temp.cancel(g, v_host) || ' ' || pg_temp.old_delete(array[g], v_host) || ' ' || pg_temp.state(g));
  perform pg_temp.keep('played_kept', tests.roster_status(g, v_amy) || ' ' || (select count(*) from public.cheers where event_id = g) || ' ' || pg_temp.told(g, v_amy));
  g := tests.create_event(v_host, now() - interval '7 days');
  insert into public.event_attendees (event_id, user_id) values (g, v_host);
  perform pg_temp.keep('played_alone', pg_temp.cancel(g, v_host) || ' ' || pg_temp.state(g));

  -- ── The host clears the roster first (what the integration sweep does): really deleted ──
  g := tests.create_event(v_host, soon);
  insert into public.event_attendees (event_id, user_id) values (g, v_amy);
  perform pg_temp.cancel(g, v_host);
  delete from public.event_attendees where event_id = g and user_id = v_amy;
  perform pg_temp.keep('cleared', pg_temp.old_delete(array[g], v_host) || ' ' || pg_temp.state(g));

  -- ── The server itself (SQL editor, service role) still deletes for good ──
  g := tests.create_event(v_host, soon);
  insert into public.event_attendees (event_id, user_id) values (g, v_amy);
  delete from public.events where id = g;
  perform pg_temp.keep('server', pg_temp.state(g));
  g := tests.create_event(v_host, soon);
  insert into public.event_attendees (event_id, user_id) values (g, v_amy);
  set local role service_role;
  delete from public.events where id = g;
  reset role;
  perform pg_temp.keep('service', pg_temp.state(g));

  -- ── Deleting a club leaves its games to their players ──
  select id into v_city from public.major_cities limit 1;
  insert into public.clubs (name, created_by, major_city_id) values ('Cancel Club', v_host, v_city) returning id into v_club;
  g := tests.create_event(v_host, soon);
  update public.events set club_id = v_club where id = g;
  insert into public.event_attendees (event_id, user_id) values (g, v_amy);
  perform tests.as_user(v_host);
  delete from public.clubs where id = v_club;
  reset role;
  perform pg_temp.keep('club', (select count(*)::text from public.clubs where id = v_club) || ' ' || pg_temp.state(g) || ' ' || tests.roster_status(g, v_amy));
end;
$$;

select is(current_setting('t.solo'), 'deleted gone', 'nobody else on it (own +1 included): deleted');
select is(current_setting('t.solo_again'), 'P0002', 'a game that is gone says so');
select is(current_setting('t.joined'), 'cancelled cancelled', 'with players on it: cancelled, the game stays');
select is(current_setting('t.joined_told'), '11111', 'joined, waitlisted, asked to join, +1 on VTeam and co-host are each told once');
select is(current_setting('t.joined_host'), '0', 'the host who cancelled isn''t told');
select is(current_setting('t.joined_kept'), 'attending', 'the roster stays readable');
select is(current_setting('t.again'), 'cancelled 1', 'cancelling twice tells nobody twice');
select is(current_setting('t.old_again'), 'ok cancelled 1', 'a later DELETE from an old build changes nothing');
select is(current_setting('t.late_join'), '22023 out', 'nobody joins a cancelled game');
select is(current_setting('t.late_guest'), '22023', 'nor brings a +1');
select is(current_setting('t.leave_after'), 'out', 'leaving a cancelled game still works');
select is(current_setting('t.only_waitlist'), 'cancelled 1', 'a waitlisted player alone keeps the game and is told');
select is(current_setting('t.only_request'), 'cancelled 1', 'a player who asked to join alone keeps the game and is told');
select is(current_setting('t.only_guest'), 'cancelled 1', 'a player whose +1 is on it is told');
select is(current_setting('t.only_cohost'), 'cancelled 1', 'a co-host alone is told');
select is(current_setting('t.paid'), 'cancelled 1 0', 'a paid spot becomes one open play credit; an unpaid one doesn''t');
select is(current_setting('t.paid_told'), '10', 'the paid player hears about the credit');
select is(current_setting('t.unpaid_released'), 'true', 'nobody is asked to pay any more');
select is(current_setting('t.paid_twice'), 'cancelled 1', 'cancelling twice credits once');
select is(current_setting('t.order_kept'), '1', 'the paid order stays on record');
select is(current_setting('t.late_payment'), '1', 'a payment that lands after the cancel becomes a credit');
select is(current_setting('t.only_hold'), 'out cancelled cancelled', 'a payment on its way keeps the game, so it can be settled');
select is(current_setting('t.team'), 'cancelled 3', 'a team pass gets a credit for every spot');
select is(current_setting('t.team_told'), '110', 'the pass holder and the teammate are told once, and not that the team gave up its spots');
select is(current_setting('t.tournament'), 'cancelled 0 1 1', 'a paid tournament: a refund request to the organizer');
select is(current_setting('t.old'), 'ok cancelled gone', 'an old build''s DELETE: cancelled with players, deleted without');
select is(current_setting('t.old_told'), '11 2', 'an old build''s DELETE tells and credits the same');
select is(current_setting('t.stranger'), '42501 42501 ok on 0', 'only the host: a stranger and a player are refused, nothing changes');
select is(current_setting('t.played'), '22023 22023 on', 'a played game with others on it can''t be cancelled or deleted');
select is(current_setting('t.played_kept'), 'attending 1 0', 'its players keep their record and hear nothing');
select is(current_setting('t.played_alone'), 'deleted gone', 'a past game nobody else was on is deleted');
select is(current_setting('t.cleared'), 'ok gone', 'once nobody is on it, it can go');
select is(current_setting('t.server'), 'gone', 'the database owner still deletes for good');
select is(current_setting('t.service'), 'gone', 'the service role still deletes for good');
select is(current_setting('t.club'), '0 on attending', 'deleting a club keeps its games and their players');

select ok(has_function_privilege('authenticated', 'public.cancel_event(uuid)', 'execute'), 'signed-in players may call cancel_event');
select ok(not has_function_privilege('anon', 'public.cancel_event(uuid)', 'execute'), 'guests may not');
select ok(not has_function_privilege('authenticated', 'public.event_has_others(uuid, uuid)', 'execute'), 'the helper is server-side only');
select * from finish();
rollback;
