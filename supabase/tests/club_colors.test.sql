-- Club colors (Dec 5 2026): the database keeps every club color readable under white text (the same
-- line as utils/clubStyle.ts), allows one to three colors and a known layout, and the Events feed
-- carries a game's club colors so cards need no second read.
begin;
select plan(10);

select ok(public.club_color_readable('#767676'), '#767676 is just readable (4.54:1)');
select ok(not public.club_color_readable('#777777'), '#777777 is just not');
select ok(not public.club_color_readable('#F2C14E'), 'a light yellow is refused');

do $$
declare
  v_owner uuid := tests.create_user('cc_owner');
  v_city uuid := (select id from public.major_cities limit 1);
  v_club uuid;
  v_event uuid;
  v_err text;
  v_feed jsonb;
begin
  insert into public.clubs (name, created_by, major_city_id) values ('Eastside Sand', v_owner, v_city) returning id into v_club;
  perform set_config('t.defaults', (select (colors is null and color_layout = 'solid')::text from public.clubs where id = v_club), true);

  begin update public.clubs set colors = array['#0B6E8A', '#FFFFFF'] where id = v_club; v_err := 'none'; exception when others then v_err := sqlstate; end;
  perform set_config('t.white', v_err, true);
  begin update public.clubs set colors = array['#0B6E8A', '#0B6E8A', '#0B6E8A', '#0B6E8A'] where id = v_club; v_err := 'none'; exception when others then v_err := sqlstate; end;
  perform set_config('t.four', v_err, true);
  begin update public.clubs set color_layout = 'zigzag' where id = v_club; v_err := 'none'; exception when others then v_err := sqlstate; end;
  perform set_config('t.layout', v_err, true);

  update public.clubs set colors = array['#0B6E8A', '#9A6B00'], color_layout = 'diagonal' where id = v_club;
  perform set_config('t.saved', (select colors[2] || ' ' || color_layout from public.clubs where id = v_club), true);

  v_event := tests.create_event(v_owner, now() + interval '2 days', 120, 12);
  update public.events set club_id = v_club where id = v_event;
  perform tests.as_user(v_owner);
  v_feed := public.get_feed_span(now(), now() + interval '7 days', null);
  reset role;
  -- Report club: another player reports its owner, with the club's name, picture and colors kept.
  declare v_reporter uuid := tests.create_user('cc_reporter');
  begin
    perform tests.as_user(v_reporter);
    perform public.report_user(v_owner, 'club', v_club, 'other', null);
    reset role;
    perform set_config('t.report', (select context_snapshot from public.user_reports where reporter_id = v_reporter and context_kind = 'club'), true);
  end;
  perform set_config('t.feed', (select e->'clubs'->'colors'->>0 || ' ' || (e->'clubs'->>'color_layout')
    from jsonb_array_elements(v_feed->'events') e where (e->>'id')::uuid = v_event), true);
end;
$$;

select is(current_setting('t.white'), '23514', 'a club can''t save a color white text won''t read on');
select is(current_setting('t.four'), '23514', 'at most three colors');
select is(current_setting('t.layout'), '23514', 'only the known layouts');
select is(current_setting('t.saved'), '#9A6B00 diagonal', 'readable colors and a layout save');
select is(current_setting('t.feed'), '#0B6E8A diagonal', 'the feed carries a game''s club colors and layout');
select is(current_setting('t.report'), 'Club: Eastside Sand · colors #0B6E8A #9A6B00', 'a club can be reported, keeping its name and colors as they were');
select is(current_setting('t.defaults'), 'true', 'a new club has no colors (looks as today) and the solid layout');

select * from finish();
rollback;
