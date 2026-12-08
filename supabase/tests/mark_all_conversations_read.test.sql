-- Read all chats (migration 20261208090000_mark_all_conversations_read.sql): marks only the
-- caller's chats with someone else's message since their last read, and nobody else's.
begin;
select plan(5);

do $$
declare
  v_amy  uuid := tests.create_user('mar_amy');
  v_ben  uuid := tests.create_user('mar_ben');
  v_cara uuid := tests.create_user('mar_cara');
  c1 uuid := gen_random_uuid();  -- Ben wrote to Amy: unread
  c2 uuid := gen_random_uuid();  -- Cara wrote to Amy: unread
  c3 uuid := gen_random_uuid();  -- only Amy wrote: nothing to read
  v_old timestamptz := now() - interval '1 day';
begin
  insert into public.conversations (id, type) values (c1, 'dm'), (c2, 'dm'), (c3, 'dm');
  insert into public.conversation_members (conversation_id, user_id, last_read_at) values
    (c1, v_amy, v_old), (c1, v_ben, v_old), (c2, v_amy, v_old), (c2, v_cara, v_old), (c3, v_amy, v_old), (c3, v_ben, v_old);
  insert into public.messages (conversation_id, sender_id, content) values
    (c1, v_ben, 'Playing Sat?'), (c2, v_cara, 'Need a sub'), (c3, v_amy, 'hey');

  perform tests.as_user(v_amy);
  perform set_config('t.count', public.mark_all_conversations_read()::text, true);
  perform set_config('t.again', public.mark_all_conversations_read()::text, true);
  reset role;

  perform set_config('t.amy_read', (select bool_and(last_read_at > now() - interval '1 minute')::text
    from public.conversation_members where user_id = v_amy and conversation_id in (c1, c2)), true);
  perform set_config('t.c3_untouched', (select (last_read_at = v_old)::text
    from public.conversation_members where user_id = v_amy and conversation_id = c3), true);
  perform set_config('t.ben_untouched', (select (last_read_at = v_old)::text
    from public.conversation_members where user_id = v_ben and conversation_id = c1), true);
end;
$$;

select is(current_setting('t.count')::int, 2, 'marks the two chats with an unread message and says how many');
select is(current_setting('t.amy_read'), 'true', 'both are read for the caller');
select is(current_setting('t.c3_untouched'), 'true', 'a chat with nothing new is left alone');
select is(current_setting('t.ben_untouched'), 'true', 'the other member''s read mark doesn''t change');
select is(current_setting('t.again')::int, 0, 'a second call marks nothing');

select * from finish();
