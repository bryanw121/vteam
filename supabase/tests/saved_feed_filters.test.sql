-- #557: a saved Events filter with "Tell me about new games" tells the player about a new vteam game
-- from a host or club it names; never with notify off, never without a club or host named, never
-- when the surface doesn't match. At most 10 filters are stored.
begin;
select plan(6);

do $$
declare
  v_host uuid := tests.create_user('sf_host');
  v_fan uuid := tests.create_user('sf_fan');
  v_off uuid := tests.create_user('sf_off');
  v_any uuid := tests.create_user('sf_any');
  v_sand uuid := tests.create_user('sf_sand');
  v_game uuid := tests.create_event(v_host, now() + interval '1 day', 120, 12);
  v_err text;
begin
  update public.events set created_at = (now() at time zone 'UTC') - interval '30 minutes', surface = 'indoor', title = 'Wed Indoor 6s'
   where id = v_game;
  insert into public.user_settings (user_id, saved_feed_filters) values
    (v_fan, jsonb_build_array(jsonb_build_object('id', 'a', 'name', 'Sam''s games', 'notify', true,
      'filters', jsonb_build_object('type', 'all', 'surface', 'any', 'hosts', jsonb_build_array('h:' || v_host))))),
    (v_off, jsonb_build_array(jsonb_build_object('id', 'b', 'name', 'Quiet', 'notify', false,
      'filters', jsonb_build_object('type', 'all', 'surface', 'any', 'hosts', jsonb_build_array('h:' || v_host))))),
    (v_any, jsonb_build_array(jsonb_build_object('id', 'c', 'name', 'Anything', 'notify', true,
      'filters', jsonb_build_object('type', 'all', 'surface', 'any', 'hosts', '[]'::jsonb)))),
    (v_sand, jsonb_build_array(jsonb_build_object('id', 'd', 'name', 'Sam on sand', 'notify', true,
      'filters', jsonb_build_object('type', 'all', 'surface', 'sand', 'hosts', jsonb_build_array('h:' || v_host)))));

  perform public.send_new_game_alerts();
  perform set_config('t.fan', coalesce((select title from public.notifications where user_id = v_fan and notification_type = 'new_game'), 'none'), true);
  perform set_config('t.fan_link', coalesce((select data ->> 'deep_link' from public.notifications where user_id = v_fan and notification_type = 'new_game'), 'none'), true);
  perform set_config('t.others', (select count(*)::text from public.notifications where user_id in (v_off, v_any, v_sand) and notification_type = 'new_game'), true);

  begin
    update public.user_settings
       set saved_feed_filters = (select jsonb_agg(jsonb_build_object('id', g::text, 'name', 'f' || g)) from generate_series(1, 11) g)
     where user_id = v_fan;
    v_err := 'saved';
  exception when check_violation then v_err := '23514';
  end;
  perform set_config('t.eleven', v_err, true);
end;
$$;

select is(current_setting('t.fan'), 'New game for Sam''s games', 'a saved filter naming the host tells the player, in the filter''s name');
select is(current_setting('t.fan_link') like '/event/%', true, 'it opens the game');
select is(current_setting('t.others'), '0', 'no alert with notify off, without a club or host named, or on another surface');
select is(current_setting('t.eleven'), '23514', 'at most 10 saved filters');
select ok(exists (select 1 from information_schema.columns where table_name = 'user_settings' and column_name = 'saved_feed_filters'), 'the column exists');
select is((select column_default from information_schema.columns where table_name = 'user_settings' and column_name = 'saved_feed_filters'), '''[]''::jsonb', 'empty by default');

select * from finish();
rollback;
