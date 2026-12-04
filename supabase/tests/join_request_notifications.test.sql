begin;
select plan(5);

-- The server sends the notifications the app used to write itself and RLS always refused (#495):
-- join requests to the host, the answer to the player, and "you're a co-host". Also: a player can
-- edit and delete their own comment, and nobody else's.
do $$
declare
  v_host uuid := tests.create_user('jr_host');
  v_amy uuid := tests.create_user('jr_amy');
  v_bo uuid := tests.create_user('jr_bo');
  g uuid := tests.create_event(v_host, now() + interval '3 days');
  c uuid;
begin
  update public.events set requires_approval = true where id = g;
  insert into public.event_attendees (event_id, user_id, status) values (g, v_amy, 'requested');
  update public.event_attendees set status = 'denied', denial_reason = 'Full roster' where event_id = g and user_id = v_amy;
  update public.event_attendees set status = 'requested' where event_id = g and user_id = v_amy;
  update public.event_attendees set status = 'attending' where event_id = g and user_id = v_amy;
  insert into public.event_cohosts (event_id, user_id, added_by) values (g, v_bo, v_host);

  perform set_config('t.host', (select string_agg(notification_type, ',' order by created_at) from public.notifications where user_id = v_host), true);
  perform set_config('t.amy', (select string_agg(notification_type || ':' || body, ' | ' order by created_at) from public.notifications where user_id = v_amy), true);
  perform set_config('t.bo', (select string_agg(notification_type, ',') from public.notifications where user_id = v_bo), true);

  insert into public.event_comments (event_id, user_id, body) values (g, v_amy, 'see you there') returning id into c;
  perform set_config('t.comment', c::text, true);
  perform set_config('t.amy_id', v_amy::text, true);
  perform set_config('t.bo_id', v_bo::text, true);
end;
$$;

select is(current_setting('t.host'), 'join_request,join_request', 'the host hears about each request');
select matches(current_setting('t.amy'), '^request_denied:.*denied: Full roster \| request_approved:', 'the player hears the answer, with the host''s reason');
select is(current_setting('t.bo'), 'cohost_added', 'a new co-host is told');

select tests.as_user(current_setting('t.amy_id')::uuid);
select lives_ok(
  $$ update public.event_comments set body = 'running late', edited_at = now() where id = current_setting('t.comment')::uuid $$,
  'a player can edit their own comment');
reset role;
select tests.as_user(current_setting('t.bo_id')::uuid);
do $$
declare n int;
begin
  update public.event_comments set deleted_at = now() where id = current_setting('t.comment')::uuid;
  get diagnostics n = row_count;
  perform set_config('t.bo_deleted', n::text, true);
end;
$$;
select is(current_setting('t.bo_deleted'), '0', 'and nobody else can delete it');
reset role;

select * from finish();
rollback;
