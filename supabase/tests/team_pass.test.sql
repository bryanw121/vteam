-- Team passes (Dec 5 2026): a player holds every spot of a Team pass at once, pays once, can rename
-- teammate spots until the game starts, and gives them all up together. The game never goes over
-- its limit, and a team pass is refunded, never turned into a one-spot credit.
begin;
select plan(20);

create or replace function pg_temp.pay(p_hold uuid, p_order text, p_cents int default 6600)
returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('holdId', p_hold, 'orderId', p_order, 'lineItemId', p_order || '-1', 'amountCents', p_cents))
$$;
create or replace function pg_temp.guests(p_event uuid)
returns int language sql as $$ select count(*)::int from public.event_guests where event_id = p_event and status = 'attending' $$;

do $$
declare
  v_host uuid := tests.create_user('tp_host');
  v_amy  uuid := tests.create_user('tp_amy');
  v_bo   uuid := tests.create_user('tp_bo');
  v_cy   uuid := tests.create_user('tp_cy');
  v_store uuid; g uuid; g_small uuid; g_late uuid; g_full uuid; g_give uuid; v_hold uuid; v_spot uuid; v_err text;
begin
  v_store := public.save_payment_store(v_host, null, 'Team Pass Store', 'teampass.example.com', 'key-team-pass-0000000000000');
  g := tests.paid_game(v_host, v_store, now() + interval '3 days', 1200, 12);
  g_small := tests.paid_game(v_host, v_store, now() + interval '3 days', 1200, 4);
  g_late := tests.paid_game(v_host, v_store, now() + interval '3 days', 1200, 8);
  g_full := tests.paid_game(v_host, v_store, now() + interval '3 days', 1200, 6);
  g_give := tests.paid_game(v_host, v_store, now() + interval '3 days', 1200, 12);

  -- ── The host links a Team pass; nobody else can ──
  perform tests.as_user(v_host);
  perform public.set_event_team_pass(g, v_store, 'team-6', null, 'https://example.com/team', 'Team Day Pass', 6600, 6);
  perform public.set_event_team_pass(g_small, v_store, 'team-6', null, 'https://example.com/team', 'Team Day Pass', 6600, 6);
  perform public.set_event_team_pass(g_late, v_store, 'team-6', null, 'https://example.com/team', 'Team Day Pass', 6600, 6);
  perform public.set_event_team_pass(g_full, v_store, 'team-6', null, 'https://example.com/team', 'Team Day Pass', 6600, 6);
  perform public.set_event_team_pass(g_give, v_store, 'team-6', null, 'https://example.com/team', 'Team Day Pass', 6600, 6);
  reset role;
  perform tests.as_user(v_amy);
  begin
    perform public.set_event_team_pass(g, v_store, 'team-x', null, 'https://example.com/x', 'X', 100, 3);
    v_err := 'none';
  exception when others then v_err := sqlstate;
  end;
  perform set_config('t.not_host', v_err, true);

  -- ── Amy picks the Team pass: 6 spots held, one named now ──
  perform set_config('t.spots', public.join_with_team_pass(g, array['Maya'])::text, true);
  reset role;
  select id into v_hold from public.event_payment_holds where event_id = g and user_id = v_amy;
  perform set_config('t.hold_spots', (select spots::text from public.event_payment_holds where id = v_hold), true);
  perform set_config('t.held_guests', pg_temp.guests(g)::text, true);
  perform set_config('t.named', (exists (select 1 from public.event_guests where pass_hold_id = v_hold and first_name = 'Maya'))::text, true);
  perform set_config('t.open', (select count(*)::text from public.event_guests where pass_hold_id = v_hold and first_name = 'Open spot'), true);

  -- ── Not enough room for a team: refused, nothing held ──
  insert into public.event_attendees (event_id, user_id) values (g_small, v_cy);
  perform tests.as_user(v_bo);
  begin
    perform public.join_with_team_pass(g_small, '{}');
    v_err := 'none';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  perform set_config('t.too_small', v_err, true);
  perform set_config('t.small_untouched', (tests.roster_status(g_small, v_bo) = 'out' and pg_temp.guests(g_small) = 0)::text, true);

  -- ── Amy pays: the whole team is in ──
  perform public.record_payment_matches(v_store, pg_temp.pay(v_hold, 'tp-1'), '[]');
  perform set_config('t.amy_in', tests.roster_status(g, v_amy), true);
  perform set_config('t.paid_guests', pg_temp.guests(g)::text, true);
  perform set_config('t.paid_pill', (exists (select 1 from public.event_payments where event_id = g and user_id = v_amy))::text, true);

  -- ── After paying she renames a spot; nobody else can; she can't delete a spot by hand ──
  select id into v_spot from public.event_guests where pass_hold_id = v_hold and first_name = 'Open spot' limit 1;
  perform tests.as_user(v_amy);
  perform public.set_team_spot_name(v_spot, 'Sam');
  begin
    delete from public.event_guests where id = v_spot;
    v_err := case when found then 'deleted' else 'none' end;
  exception when others then v_err := sqlstate;
  end;
  perform set_config('t.no_delete', v_err, true);
  reset role;
  perform set_config('t.renamed', (select first_name from public.event_guests where id = v_spot), true);
  perform tests.as_user(v_bo);
  begin
    perform public.set_team_spot_name(v_spot, 'Mallory');
    v_err := 'none';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  perform set_config('t.not_yours', v_err, true);
  perform tests.as_user(v_amy);
  perform public.set_team_spot_name(v_spot, '   ');
  reset role;
  perform set_config('t.cleared', (select first_name from public.event_guests where id = v_spot), true);

  -- ── Leaving: no credit for a team pass; a refund request for the whole pass, spots open up ──
  -- (fill the game so Bo and Cy wait, then see them move up when the team leaves)
  insert into public.event_attendees (event_id, user_id)
  select g, tests.create_user('tp_fill_' || n) from generate_series(1, 6) n;
  insert into public.event_attendees (event_id, user_id) values (g, v_bo), (g, v_cy);
  perform set_config('t.bo_waits', tests.roster_status(g, v_bo), true);
  update public.event_payment_holds set paid_at = now() where event_id = g and paid_at is null;   -- the fillers paid
  perform tests.as_user(v_amy);
  begin
    perform public.leave_paid_game(g, 'credit');
    v_err := 'none';
  exception when others then v_err := sqlstate;
  end;
  perform set_config('t.no_credit', v_err, true);
  perform public.leave_paid_game(g, 'refund');
  reset role;
  perform set_config('t.refund_amount', (select amount_cents::text from public.payment_refund_requests where event_id = g and user_id = v_amy), true);
  perform set_config('t.team_gone', (pg_temp.guests(g) = 0 and tests.roster_status(g, v_amy) = 'out')::text, true);
  perform set_config('t.moved_up', (tests.roster_status(g, v_bo) = 'attending' and tests.roster_status(g, v_cy) = 'attending')::text, true);

  -- ── Time runs out on an unpaid team hold: every spot goes ──
  perform tests.as_user(v_amy);
  perform public.join_with_team_pass(g_late, '{}');
  reset role;
  update public.event_payment_holds set expires_at = now() - interval '40 minutes', held_at = now() - interval '50 minutes'
   where event_id = g_late and user_id = v_amy;
  perform public.release_expired_payment_holds();
  perform set_config('t.released', (pg_temp.guests(g_late) = 0 and tests.roster_status(g_late, v_amy) = 'out')::text, true);

  -- ── The payment comes through late while there's room: the team comes back, spots open to name ──
  select id into v_hold from public.event_payment_holds where event_id = g_late and user_id = v_amy;
  perform public.record_payment_matches(v_store, pg_temp.pay(v_hold, 'tp-late'), '[]');
  perform set_config('t.late_back', (tests.roster_status(g_late, v_amy) = 'attending' and pg_temp.guests(g_late) = 5)::text, true);

  -- ── Late again, but the game filled meanwhile: refunded, nobody seated over the limit ──
  perform tests.as_user(v_amy);
  perform public.join_with_team_pass(g_full, '{}');
  reset role;
  update public.event_payment_holds set expires_at = now() - interval '40 minutes', held_at = now() - interval '50 minutes'
   where event_id = g_full and user_id = v_amy;
  perform public.release_expired_payment_holds();
  insert into public.event_attendees (event_id, user_id) values (g_full, v_bo), (g_full, v_cy);
  select id into v_hold from public.event_payment_holds where event_id = g_full and user_id = v_amy;
  perform public.record_payment_matches(v_store, pg_temp.pay(v_hold, 'tp-full'), '[]');
  perform set_config('t.full_refund', (tests.roster_status(g_full, v_amy) = 'out' and pg_temp.guests(g_full) = 0
    and exists (select 1 from public.payment_refund_requests where event_id = g_full and user_id = v_amy and amount_cents = 6600))::text, true);

  -- ── Give up spots before paying: the teammate spots go too ──
  perform tests.as_user(v_bo);
  perform public.join_with_team_pass(g_give, '{}');
  perform set_config('t.give_held', pg_temp.guests(g_give)::text, true);
  delete from public.event_attendees where event_id = g_give and user_id = v_bo;
  reset role;
  perform set_config('t.give_gone', pg_temp.guests(g_give)::text, true);
end;
$$;

select is(current_setting('t.not_host'), '42501', 'only the host links a team pass');
select is(current_setting('t.spots'), '6', 'joining with a team pass holds its spots');
select is(current_setting('t.hold_spots'), '6', 'the hold covers every spot');
select is(current_setting('t.held_guests'), '5', 'five teammate spots are held beside the player');
select is(current_setting('t.named'), 'true', 'a teammate named at join is on the roster');
select is(current_setting('t.open'), '4', 'the rest are open spots');
select is(current_setting('t.too_small'), '22023', 'a team pass needs every spot free');
select is(current_setting('t.small_untouched'), 'true', 'a refused team pass holds nothing');
select is(current_setting('t.amy_in'), 'attending', 'paying keeps the player in');
select is(current_setting('t.paid_guests'), '5', 'and the whole team with them');
select is(current_setting('t.paid_pill'), 'true', 'the host sees them as paid');
select is(current_setting('t.renamed'), 'Sam', 'a spot can be renamed after paying');
select is(current_setting('t.not_yours'), '42501', 'only the pass holder renames its spots');
select is(current_setting('t.cleared'), 'Open spot', 'clearing a name leaves the spot open, still held');
select is(current_setting('t.no_delete'), '42501', 'a team spot can''t be removed by hand');
select is(current_setting('t.no_credit'), '22023', 'a team pass is never turned into a one-spot credit');
select is(current_setting('t.refund_amount'), '6600', 'leaving asks the host to refund the whole pass');
select ok(current_setting('t.team_gone')::boolean and current_setting('t.moved_up')::boolean and current_setting('t.bo_waits') = 'waitlisted',
  'leaving frees every spot and the waitlist moves up into them');
select ok(current_setting('t.released')::boolean and current_setting('t.late_back')::boolean,
  'time running out frees every spot; a late payment with room brings the team back');
select ok(current_setting('t.full_refund')::boolean and current_setting('t.give_held') = '5' and current_setting('t.give_gone') = '0',
  'a late payment with no room is refunded; giving up an unpaid team frees its spots');

select * from finish();
rollback;
