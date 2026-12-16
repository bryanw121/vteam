-- Read marks and the blocked list on the private user: topic (migration 20261216200000_user_topic_chat.sql, #731).
begin;
select plan(6);

do $$
declare
  v_amy  uuid := tests.create_user('ut_amy');
  v_ben  uuid := tests.create_user('ut_ben');
  v_conv uuid := gen_random_uuid();
  v_part boolean;
  v_rows int;
begin
  insert into public.conversations (id, type) values (v_conv, 'dm');
  insert into public.conversation_members (conversation_id, user_id) values (v_conv, v_amy), (v_conv, v_ben);
  v_part := exists (
    select 1 from pg_inherits i join pg_class c on c.oid = i.inhrelid
    where i.inhparent = 'realtime.messages'::regclass and c.relname = 'messages_' || to_char(now(), 'YYYY_MM_DD')
  );

  -- Amy reads the chat; then a write that leaves the mark where it was.
  update public.conversation_members set last_read_at = now() + interval '1 second' where conversation_id = v_conv and user_id = v_amy;
  update public.conversation_members set last_read_at = last_read_at where conversation_id = v_conv and user_id = v_amy;
  select count(*) into v_rows from realtime.messages
  where event = 'conversation_members.UPDATE' and topic = 'user:' || v_amy::text
    and payload->'new'->>'conversation_id' = v_conv::text and payload->'new'->>'last_read_at' is not null;
  perform set_config('t.read_once', (not v_part or v_rows = 1)::text, true);
  select count(*) into v_rows from realtime.messages where event = 'conversation_members.UPDATE' and topic = 'user:' || v_ben::text;
  perform set_config('t.read_private', (v_rows = 0)::text, true);

  -- Amy blocks Ben, then unblocks him, as herself.
  perform tests.as_user(v_amy);
  insert into public.chat_silences (user_id, silenced_user_id) values (v_amy, v_ben);
  perform set_config('t.block_saved', (select count(*) from public.chat_silences where user_id = v_amy)::text, true);
  delete from public.chat_silences where user_id = v_amy and silenced_user_id = v_ben;
  reset role;
  select count(*) into v_rows from realtime.messages
  where event in ('chat_silences.INSERT', 'chat_silences.DELETE') and topic = 'user:' || v_amy::text;
  perform set_config('t.block_sent', (not v_part or v_rows = 2)::text, true);
  select count(*) into v_rows from realtime.messages where event like 'chat_silences.%' and topic = 'user:' || v_ben::text;
  perform set_config('t.block_private', (v_rows = 0)::text, true);
end;
$$;

select is(current_setting('t.read_once'), 'true', 'moving the read mark is sent once to the reader; a write that leaves it sends nothing');
select is(current_setting('t.read_private'), 'true', 'nobody else in the chat is told you read it');
select is(current_setting('t.block_saved'), '1', 'a block still saves with the trigger on');
select is(current_setting('t.block_sent'), 'true', 'blocking and unblocking are sent to the player who did it');
select is(current_setting('t.block_private'), 'true', 'the blocked person is never told');
select ok(not has_function_privilege('authenticated', 'public.broadcast_read_mark()', 'execute')
  and not has_function_privilege('authenticated', 'public.broadcast_silence_change()', 'execute'), 'nobody can call the trigger functions');

select * from finish();
rollback;
