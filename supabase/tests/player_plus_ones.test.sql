-- Plus ones who are on VTeam (Dec 5 2026): a +1 or a team spot filled by a VTeam player makes them
-- a real attendee (points, reminders), in right away and told. Only friends or people you've played
-- with, never someone who silenced you, never a plain +1 on a paid game. A team player who leaves
-- gives the spot back to the team.
begin;
select plan(25);

do $$
declare
  v_amy  uuid := tests.create_user('pp_amy');
  v_bo   uuid := tests.create_user('pp_bo');
  v_cy   uuid := tests.create_user('pp_cy');
  v_dee  uuid := tests.create_user('pp_dee');
  v_host uuid := tests.create_user('pp_host');
  v_store uuid; g_free uuid; g_paid uuid; v_hold uuid; v_spot uuid; v_err text;
begin
  insert into public.friendships (user_id, friend_id) values (v_amy, v_bo), (v_bo, v_amy), (v_amy, v_dee), (v_dee, v_amy);
  insert into public.chat_silences (user_id, silenced_user_id) values (v_dee, v_amy);   -- Dee silenced Amy
  g_free := tests.create_event(v_host, now() + interval '3 days', 120, 12);
  insert into public.event_attendees (event_id, user_id) values (g_free, v_amy);

  -- ── A friend as a +1: in, added by Amy, told ──
  perform tests.as_user(v_amy);
  perform set_config('t.bo_status', public.add_player_plus_one(g_free, v_bo), true);
  begin perform public.add_player_plus_one(g_free, v_cy); v_err := 'none'; exception when others then v_err := sqlstate; end;
  perform set_config('t.stranger', v_err, true);
  begin perform public.add_player_plus_one(g_free, v_dee); v_err := 'none'; exception when others then v_err := sqlstate; end;
  perform set_config('t.silenced', v_err, true);
  -- A player can't mark themselves as added by someone (that's how a team spot skips paying).
  begin
    insert into public.event_attendees (event_id, user_id, added_by) values (g_free, v_amy, v_bo);
    v_err := 'none';
  exception when others then v_err := sqlstate; end;
  perform set_config('t.no_self_mark', v_err, true);
  reset role;
  perform set_config('t.bo_added_by', ((select added_by from public.event_attendees where event_id = g_free and user_id = v_bo) = v_amy)::text, true);
  perform set_config('t.bo_told', (exists (select 1 from public.notifications where user_id = v_bo and notification_type = 'added_to_game'))::text, true);

  -- ── A plain +1 who's on VTeam can't be added to a game paid on Squarespace ──
  v_store := public.save_payment_store(v_host, null, 'Plus One Store', 'plusone.example.com', 'key-plus-one-000000000000000');
  g_paid := tests.paid_game(v_host, v_store, now() + interval '3 days', 1200, 12);
  perform tests.as_user(v_host);
  perform public.set_event_team_pass(g_paid, v_store, 'team-4', null, 'https://example.com/team', 'Team Day Pass', 4400, 4);
  reset role;
  perform tests.as_user(v_amy);
  perform public.join_with_team_pass(g_paid, array['Sam']);
  begin perform public.add_player_plus_one(g_paid, v_bo); v_err := 'none'; exception when others then v_err := sqlstate; end;
  perform set_config('t.paid_plain', v_err, true);
  reset role;
  select id into v_hold from public.event_payment_holds where event_id = g_paid and user_id = v_amy;
  perform public.record_payment_matches(v_store, jsonb_build_array(jsonb_build_object('holdId', v_hold, 'orderId', 'pp-1', 'lineItemId', 'pp-1-1', 'amountCents', 4400)), '[]');

  -- ── Amy fills a team spot with Bo: Bo is in, paid by the pass, the count stays the same ──
  perform set_config('t.before', ((select count(*) from public.event_attendees where event_id = g_paid and status = 'attending')
    + (select count(*) from public.event_guests where event_id = g_paid and status = 'attending'))::text, true);
  select id into v_spot from public.event_guests where pass_hold_id = v_hold and first_name = 'Open spot' limit 1;
  perform tests.as_user(v_amy);
  perform public.set_team_spot_player(v_spot, v_bo);
  reset role;
  perform set_config('t.bo_team', ((select pass_hold_id from public.event_attendees where event_id = g_paid and user_id = v_bo) = v_hold)::text, true);
  perform set_config('t.bo_no_hold', (not exists (select 1 from public.event_payment_holds where event_id = g_paid and user_id = v_bo))::text, true);
  perform set_config('t.after', ((select count(*) from public.event_attendees where event_id = g_paid and status = 'attending')
    + (select count(*) from public.event_guests where event_id = g_paid and status = 'attending'))::text, true);

  -- ── Bo leaves 3 days out: the spot comes back to Amy's team, and she's offered a credit ──
  insert into public.event_attendees (event_id, user_id, status) values (g_paid, v_cy, 'waitlisted');
  perform tests.as_user(v_bo);
  delete from public.event_attendees where event_id = g_paid and user_id = v_bo;
  reset role;
  perform set_config('t.spot_back', (select count(*)::text from public.event_guests where pass_hold_id = v_hold and first_name = 'Open spot'), true);
  perform set_config('t.no_auto_credit', tests.credits(v_amy, v_store)::text, true);
  perform set_config('t.lead_told', (exists (select 1 from public.notifications where user_id = v_amy and notification_type = 'teammate_left' and body like '%credit%'))::text, true);

  -- ── Only Amy, and only an empty spot: Sam's named spot and a stranger are refused ──
  perform tests.as_user(v_cy);
  begin perform public.credit_team_spot((select id from public.event_guests where pass_hold_id = v_hold and first_name = 'Open spot' limit 1)); v_err := 'none'; exception when others then v_err := sqlstate; end;
  reset role;
  perform set_config('t.credit_stranger', v_err, true);
  perform tests.as_user(v_amy);
  begin perform public.credit_team_spot((select id from public.event_guests where pass_hold_id = v_hold and first_name = 'Sam')); v_err := 'none'; exception when others then v_err := sqlstate; end;
  perform set_config('t.credit_named', v_err, true);

  -- ── Amy turns one empty spot into a credit: the pass covers one fewer, the waitlist moves up ──
  perform public.credit_team_spot((select id from public.event_guests where pass_hold_id = v_hold and first_name = 'Open spot' limit 1));
  reset role;
  perform set_config('t.lead_credit', tests.credits(v_amy, v_store)::text, true);
  perform set_config('t.pass_spots', (select spots::text from public.event_payment_holds where id = v_hold), true);
  perform set_config('t.open_left', (select count(*)::text from public.event_guests where pass_hold_id = v_hold and first_name = 'Open spot'), true);
  perform set_config('t.waitlist_up', tests.roster_status(g_paid, v_cy), true);
  delete from public.event_attendees where event_id = g_paid and user_id = v_cy;

  -- ── Amy puts Bo back, then takes him off: the spot comes back and Bo is told ──
  select id into v_spot from public.event_guests where pass_hold_id = v_hold and first_name = 'Open spot' limit 1;
  perform tests.as_user(v_amy);
  perform public.set_team_spot_player(v_spot, v_bo);
  perform public.remove_added_player(g_paid, v_bo);
  reset role;
  perform set_config('t.removed', (tests.roster_status(g_paid, v_bo) = 'out'
    and exists (select 1 from public.notifications where user_id = v_bo and notification_type = 'removed_from_game'))::text, true);
  perform tests.as_user(v_cy);
  begin perform public.remove_added_player(g_paid, v_amy); v_err := 'none'; exception when others then v_err := sqlstate; end;
  reset role;
  perform set_config('t.not_yours', v_err, true);

  -- ── The team leaves: its players are out too, and told ──
  select id into v_spot from public.event_guests where pass_hold_id = v_hold and first_name = 'Open spot' limit 1;
  perform tests.as_user(v_amy);
  perform public.set_team_spot_player(v_spot, v_bo);
  perform public.leave_paid_game(g_paid, 'refund');
  reset role;
  perform set_config('t.team_gone', (tests.roster_status(g_paid, v_bo) = 'out'
    and (select count(*) from public.notifications where user_id = v_bo and notification_type = 'removed_from_game') = 2)::text, true);

  -- ── Open team spots near the start: the pass holder is reminded, once per window ──
  declare g_soon uuid; h_soon uuid;
  begin
    g_soon := tests.paid_game(v_host, v_store, now() + interval '20 hours', 1200, 12);
    perform tests.as_user(v_host);
    perform public.set_event_team_pass(g_soon, v_store, 'team-4', null, 'https://example.com/team', 'Team Day Pass', 4400, 4);
    reset role;
    perform tests.as_user(v_amy);
    perform public.join_with_team_pass(g_soon, array['Sam']);
    reset role;
    select id into h_soon from public.event_payment_holds where event_id = g_soon and user_id = v_amy;
    perform public.record_payment_matches(v_store, jsonb_build_array(jsonb_build_object('holdId', h_soon, 'orderId', 'pp-soon', 'lineItemId', 'pp-soon-1', 'amountCents', 4400)), '[]');
    perform public.remind_payment_holds();
    perform public.remind_payment_holds();
    perform set_config('t.reminded_once', (select count(*)::text from public.notifications
      where user_id = v_amy and notification_type = 'team_spots_open' and title = '2 open spots on your team'), true);
    update public.events set event_date = now() + interval '2 hours' where id = g_soon;
    perform public.remind_payment_holds();
    -- Inside 24 hours an empty spot stays the team's: no credit for it.
    perform tests.as_user(v_amy);
    begin perform public.credit_team_spot((select id from public.event_guests where pass_hold_id = h_soon and first_name = 'Open spot' limit 1)); v_err := 'none'; exception when others then v_err := sqlstate; end;
    reset role;
    perform set_config('t.credit_late', v_err, true);
    perform set_config('t.reminded_again', (select count(*)::text from public.notifications
      where user_id = v_amy and notification_type = 'team_spots_open' and body like '%starts in a few hours%'), true);
  end;
end;
$$;

select is(current_setting('t.reminded_once'), '1', 'a day out, open team spots get one reminder');
select is(current_setting('t.reminded_again'), '1', 'and one more a few hours before');
select is(current_setting('t.bo_status'), 'attending', 'a friend added as a +1 is in right away');
select is(current_setting('t.bo_added_by'), 'true', 'and the game knows who added them');
select is(current_setting('t.bo_told'), 'true', 'and they''re told');
select is(current_setting('t.stranger'), '42501', 'nobody adds a stranger');
select is(current_setting('t.silenced'), '42501', 'nobody adds someone who silenced them');
select is(current_setting('t.no_self_mark'), '42501', 'a player can''t mark themselves as added');
select is(current_setting('t.paid_plain'), '22023', 'on a paid game a plain +1 joins and pays themselves');
select is(current_setting('t.bo_team'), 'true', 'a team spot filled by a player makes them part of the team');
select is(current_setting('t.bo_no_hold'), 'true', 'a team player never gets a payment hold of their own');
select is(current_setting('t.after'), current_setting('t.before'), 'filling a spot with a player takes no extra spot');
select is(current_setting('t.spot_back'), '2', 'a team player who leaves gives the spot back to the team');
select is(current_setting('t.no_auto_credit'), '0', 'without turning it into credit on its own');
select is(current_setting('t.lead_told'), 'true', 'the pass holder hears, and is offered a credit');
select is(current_setting('t.credit_stranger'), '42501', 'nobody else turns a team spot into credit');
select is(current_setting('t.credit_named'), '22023', 'only an empty spot turns into credit');
select is(current_setting('t.lead_credit'), '1', 'the pass holder can turn an empty spot into an open play credit');
select is(current_setting('t.pass_spots'), '3', 'and the pass covers one spot fewer');
select is(current_setting('t.open_left'), '1', 'the other empty spot stays');
select is(current_setting('t.waitlist_up'), 'attending', 'the waitlist moves into the spot');
select is(current_setting('t.credit_late'), '22023', 'inside 24 hours an empty spot stays the team''s');
select is(current_setting('t.removed'), 'true', 'the pass holder can take a player off; they''re told');
select is(current_setting('t.not_yours'), '42501', 'nobody else can take a player off');
select is(current_setting('t.team_gone'), 'true', 'when the team leaves its players are out too, and told');

select * from finish();
rollback;
