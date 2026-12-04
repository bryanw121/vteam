begin;
select plan(9);

-- Badges are awarded on the server (#489). Before Dec 4 2026 the app inserted the rows itself and
-- RLS refused them, so nobody got a badge for four months; and a player could set their own tier.
do $$
declare
  v_host uuid := tests.create_user('bdg_host');
  v_amy uuid := tests.create_user('bdg_amy');
  g uuid;
  i int;
begin
  for i in 1..5 loop
    g := tests.create_event(v_host, now() - (i || ' days')::interval);
    insert into public.event_attendees (event_id, user_id, status, joined_at)
    values (g, v_amy, 'attending', now() - interval '30 days');
  end loop;
  -- A game still to come doesn't count.
  g := tests.create_event(v_host, now() + interval '2 days');
  insert into public.event_attendees (event_id, user_id, status) values (g, v_amy, 'attending');

  perform tests.as_user(v_amy);
  perform set_config('t.awarded', (select count(*)::text from public.award_my_badges()), true);
  reset role;
  perform set_config('t.attendee_tier', (select tier::text from public.user_badges where user_id = v_amy and badge_type = 'event_attendee'), true);
  perform set_config('t.beta', (select count(*)::text from public.user_badges where user_id = v_amy and badge_type = 'beta_tester'), true);
  perform set_config('t.notes', (select count(*)::text from public.notifications where user_id = v_amy and notification_type = 'badge_earned'), true);
  perform set_config('t.host_tier', (select tier::text from public.award_badges_for(v_host, false) where badge_type = 'event_host'), true);
  perform set_config('t.again', (select count(*)::text from public.award_badges_for(v_amy)), true);
  perform set_config('t.amy', v_amy::text, true);
end;
$$;

select is(current_setting('t.awarded'), '2', 'five past games: Regular (tier 2) and Beta Tester');
select is(current_setting('t.attendee_tier'), '2', 'the event badge is tier 2 (5 past games; the upcoming one doesn''t count)');
select is(current_setting('t.beta'), '1', 'Beta Tester while the beta is on');
select is(current_setting('t.notes'), '2', 'one badge_earned notification per new badge');
select is(current_setting('t.host_tier'), '2', 'the host of five past games gets Organizer');
select is(current_setting('t.again'), '0', 'a second check awards nothing');

-- Players can choose how a badge is shown, and nothing else.
select tests.as_user(current_setting('t.amy')::uuid);
select throws_ok(
  $$ insert into public.user_badges (user_id, badge_type, tier) values (current_setting('t.amy')::uuid, 'tournament_director', 1) $$,
  '42501', null, 'a player can''t give themselves a badge');
select throws_ok(
  $$ update public.user_badges set tier = 5 where user_id = current_setting('t.amy')::uuid $$,
  '42501', null, 'a player can''t raise their own tier');
select lives_ok(
  $$ update public.user_badges set display_order = 1 where user_id = current_setting('t.amy')::uuid and badge_type = 'event_attendee' $$,
  'a player can pin a badge to their profile');
reset role;

select * from finish();
rollback;
