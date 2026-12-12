-- One podium per division (#623). A two-division tournament crowns a champion in Gold and in Silver,
-- and each trophy says its division; a division of another tournament is refused; two champions in
-- one division are refused; a tournament without divisions finishes as before.
begin;
select plan(6);

do $$
declare
  v_org uuid := tests.create_user('dp_org');
  v_a uuid := tests.create_user('dp_a');   -- Gold champion
  v_b uuid := tests.create_user('dp_b');   -- Gold runner-up
  v_c uuid := tests.create_user('dp_c');   -- Silver champion
  v_d uuid := tests.create_user('dp_d');   -- Silver runner-up
  t uuid;
  other uuid;
  gold uuid;
  silver uuid;
  foreign_div uuid;
  ta uuid; tb uuid; tc uuid; td uuid;
  v_err text;
  plain uuid;
  pa uuid; pb uuid;
begin
  insert into public.tournaments (created_by, title, start_date, format, status)
  values (v_org, 'Winter Cup', now() - interval '1 day', 'pool_bracket', 'in_progress') returning id into t;
  insert into public.tournaments (created_by, title, start_date, format, status)
  values (v_org, 'Other Cup', now() - interval '1 day', 'bracket', 'in_progress') returning id into other;
  insert into public.tournament_divisions (tournament_id, name, display_order, from_place, to_place) values (t, 'Gold', 0, 1, 2) returning id into gold;
  insert into public.tournament_divisions (tournament_id, name, display_order, from_place, to_place) values (t, 'Silver', 1, 3, 4) returning id into silver;
  insert into public.tournament_divisions (tournament_id, name, display_order, from_place, to_place) values (other, 'Gold', 0, 1, 2) returning id into foreign_div;

  insert into public.tournament_teams (tournament_id, name, status) values (t, 'Aces', 'registered') returning id into ta;
  insert into public.tournament_teams (tournament_id, name, status) values (t, 'Blockers', 'registered') returning id into tb;
  insert into public.tournament_teams (tournament_id, name, status) values (t, 'Cobras', 'registered') returning id into tc;
  insert into public.tournament_teams (tournament_id, name, status) values (t, 'Diggers', 'registered') returning id into td;
  insert into public.tournament_team_members (team_id, user_id) values (ta, v_a), (tb, v_b), (tc, v_c), (td, v_d);

  perform tests.as_user(v_org);

  -- A division of another tournament: refused.
  begin
    perform public.complete_tournament(t, jsonb_build_array(
      jsonb_build_object('team_id', ta, 'place', 1, 'division_id', foreign_div)));
    v_err := 'none';
  exception when others then v_err := sqlstate; end;
  perform set_config('t.foreign', v_err, true);

  -- Two champions in Gold: refused.
  begin
    perform public.complete_tournament(t, jsonb_build_array(
      jsonb_build_object('team_id', ta, 'place', 1, 'division_id', gold),
      jsonb_build_object('team_id', tb, 'place', 1, 'division_id', gold)));
    v_err := 'none';
  exception when others then v_err := sqlstate; end;
  perform set_config('t.two_champs', v_err, true);

  -- A champion in each division: fine, four trophies.
  perform set_config('t.count', public.complete_tournament(t, jsonb_build_array(
    jsonb_build_object('team_id', ta, 'place', 1, 'division_id', gold),
    jsonb_build_object('team_id', tb, 'place', 2, 'division_id', gold),
    jsonb_build_object('team_id', tc, 'place', 1, 'division_id', silver),
    jsonb_build_object('team_id', td, 'place', 2, 'division_id', silver)))::text, true);
  reset role;

  perform set_config('t.trophies', (
    select string_agg(tt.team_name || ':' || tt.place || ':' || coalesce(tt.division_name, '-'), ',' order by tt.division_name, tt.place)
      from public.tournament_trophies tt where tt.tournament_id = t), true);

  -- A renamed division keeps the trophy's label.
  update public.tournament_divisions set name = 'Platinum' where id = gold;
  perform set_config('t.kept', (select division_name from public.tournament_trophies where user_id = v_a and tournament_id = t), true);

  -- No divisions: as before.
  insert into public.tournaments (created_by, title, start_date, format, status)
  values (v_org, 'Plain Cup', now() - interval '1 day', 'bracket', 'in_progress') returning id into plain;
  insert into public.tournament_teams (tournament_id, name, status) values (plain, 'P1', 'registered') returning id into pa;
  insert into public.tournament_teams (tournament_id, name, status) values (plain, 'P2', 'registered') returning id into pb;
  insert into public.tournament_team_members (team_id, user_id) values (pa, v_a), (pb, v_b);
  perform tests.as_user(v_org);
  perform public.complete_tournament(plain, jsonb_build_array(
    jsonb_build_object('team_id', pa, 'place', 1), jsonb_build_object('team_id', pb, 'place', 2)));
  reset role;
  perform set_config('t.plain', (select string_agg(place || ':' || coalesce(division_id::text, '-'), ',' order by place)
                                   from public.tournament_trophies where tournament_id = plain), true);
end;
$$;

select is(current_setting('t.foreign'), '22023', 'a division of another tournament is refused');
select is(current_setting('t.two_champs'), '22023', 'two champions in one division are refused');
select is(current_setting('t.count'), '4', 'a podium per division gives every roster its trophy');
select is(current_setting('t.trophies'), 'Aces:1:Gold,Blockers:2:Gold,Cobras:1:Silver,Diggers:2:Silver', 'each trophy names its division');
select is(current_setting('t.kept'), 'Gold', 'a renamed division keeps the name the trophy was won under');
select is(current_setting('t.plain'), '1:-,2:-', 'a tournament without divisions finishes as before');

select * from finish();
rollback;
