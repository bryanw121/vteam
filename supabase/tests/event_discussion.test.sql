begin;
select plan(8);

-- New comments in a game's Discussion reach the people in that game (Dec 6 2026: players forming a
-- team there were never told anyone had posted). Joined and waitlisted players, the host and
-- co-hosts hear about it; the poster, outsiders and anyone who silenced the poster don't; later
-- comments fold into one unread row per game; announcements and @mentions keep their own types.
do $$
declare
  v_host uuid := tests.create_user('ed_host');
  v_amy uuid := tests.create_user('ed_amy');     -- joined, posts
  v_wes uuid := tests.create_user('ed_wes');     -- waitlisted
  v_cam uuid := tests.create_user('ed_cam');     -- co-host
  v_sid uuid := tests.create_user('ed_sid');     -- joined, silenced Amy
  v_out uuid := tests.create_user('ed_out');     -- not in the game
  v_off uuid := tests.create_user('ed_off');     -- joined, had My games (announcements) off
  g uuid := tests.create_event(v_host, now() + interval '3 days', 120, 2);
begin
  insert into public.event_attendees (event_id, user_id, status) values (g, v_amy, 'attending');
  insert into public.event_attendees (event_id, user_id, status) values (g, v_sid, 'attending');
  insert into public.event_attendees (event_id, user_id, status) values (g, v_wes, 'waitlisted');
  insert into public.event_cohosts (event_id, user_id, added_by) values (g, v_cam, v_host);
  insert into public.chat_silences (user_id, silenced_user_id) values (v_sid, v_amy);
  insert into public.event_attendees (event_id, user_id, status) values (g, v_off, 'waitlisted');
  insert into public.user_settings (user_id, notification_prefs)
  values (v_off, '{"in_app": {"event_announcement": false}, "push": {"event_announcement": false}}')
  on conflict (user_id) do update set notification_prefs = excluded.notification_prefs;

  insert into public.event_comments (event_id, user_id, body) values (g, v_amy, 'Anyone want to form a team?');
  perform set_config('t.first', (
    select string_agg(who, ',' order by who) from (
      select case n.user_id when v_host then 'host' when v_wes then 'wes' when v_cam then 'cam'
                            when v_amy then 'amy' when v_sid then 'sid' when v_off then 'off' else 'other' end as who
        from public.notifications n where n.notification_type = 'event_discussion' and n.data->>'event_id' = g::text) t), true);
  perform set_config('t.link', (select data->>'deep_link' from public.notifications
                                 where user_id = v_wes and notification_type = 'event_discussion'), true);
  perform set_config('t.g', g::text, true);

  insert into public.event_comments (event_id, user_id, body) values (g, v_amy, 'Need one more');
  perform set_config('t.folded', (select count(*) || ':' || max(group_count) || ':' || max(title) || ':' || max(body)
                                    from public.notifications where user_id = v_wes and notification_type = 'event_discussion'), true);

  update public.notifications set read_at = now() where user_id = v_wes and notification_type = 'event_discussion';
  insert into public.event_comments (event_id, user_id, body) values (g, v_host, 'Courts 3 and 4');
  perform set_config('t.after_read', (select count(*) filter (where read_at is null) || '/' || count(*)
                                        from public.notifications where user_id = v_wes and notification_type = 'event_discussion'), true);

  -- An announcement: joined players get event_announcement, not a second discussion row.
  update public.notifications set read_at = now() where notification_type = 'event_discussion' and data->>'event_id' = g::text;
  insert into public.event_comments (event_id, user_id, body, is_announcement) values (g, v_host, 'Moved to 7pm', true);
  perform set_config('t.announce_amy', (select string_agg(notification_type, ',' order by notification_type)
                                          from public.notifications where user_id = v_amy and read_at is null), true);
  perform set_config('t.announce_wes', (select count(*)::text from public.notifications
                                          where user_id = v_wes and notification_type = 'event_discussion' and read_at is null), true);

  -- An @mention: the mentioned co-host gets user_mentioned only.
  update public.notifications set read_at = now() where user_id = v_cam;
  insert into public.event_comments (event_id, user_id, body, mentions) values (g, v_amy, 'Cam, can you bring a ball?', array[v_cam]);
  perform set_config('t.mention_cam', (select string_agg(notification_type, ',') from public.notifications
                                         where user_id = v_cam and read_at is null), true);
  perform set_config('t.outsider', (select count(*)::text from public.notifications where user_id = v_out), true);
end;
$$;

select is(current_setting('t.first'), 'cam,host,wes', 'joined and waitlisted players, host and co-host hear about it; not the poster, someone who silenced them, or someone with My games off');
select is(current_setting('t.link'), '/event/' || current_setting('t.g') || '?tab=discussion', 'it opens the Discussion tab');
select matches(current_setting('t.folded'), '^1:2:.*2 new comments:.*Need one more$', 'a second comment folds into the same unread row with the latest line');
select is(current_setting('t.after_read'), '1/2', 'once read, the next comment starts a new row (and so a new push)');
select is(current_setting('t.announce_amy'), 'event_announcement', 'an announcement reaches joined players once, as an announcement');
select is(current_setting('t.announce_wes'), '1', 'and the waitlist hears about it as a new comment');
select is(current_setting('t.mention_cam'), 'user_mentioned', 'someone @mentioned gets the mention only');
select is(current_setting('t.outsider'), '0', 'people not in the game hear nothing');

select * from finish();
rollback;
