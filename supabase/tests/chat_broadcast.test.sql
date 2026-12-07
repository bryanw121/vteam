-- Chat over Broadcast (migration 20261206040000_chat_broadcast.sql): who may join a private
-- chat topic, and that sending a message or a reaction still works with the broadcast triggers.
begin;
select plan(10);

do $$
declare
  v_amy   uuid := tests.create_user('bc_amy');
  v_ben   uuid := tests.create_user('bc_ben');
  v_cara  uuid := tests.create_user('bc_cara');   -- not in the conversation
  v_conv  uuid := gen_random_uuid();
  v_msg   uuid;
  v_part  boolean;
  v_rows  int;
begin
  insert into public.conversations (id, type) values (v_conv, 'dm');
  insert into public.conversation_members (conversation_id, user_id) values (v_conv, v_amy), (v_conv, v_ben);

  perform tests.as_user(v_amy);
  perform set_config('t.own_user',   public.chat_topic_allowed('user:' || v_amy::text)::text, true);
  perform set_config('t.other_user', public.chat_topic_allowed('user:' || v_ben::text)::text, true);
  perform set_config('t.member_chat', public.chat_topic_allowed('chat:' || v_conv::text)::text, true);
  perform set_config('t.bad_topic',  public.chat_topic_allowed('chat:not-a-uuid')::text, true);
  perform set_config('t.other_kind', public.chat_topic_allowed('event:' || v_conv::text)::text, true);
  reset role;

  perform tests.as_user(v_cara);
  perform set_config('t.outsider_chat', public.chat_topic_allowed('chat:' || v_conv::text)::text, true);
  reset role;

  perform set_config('request.jwt.claims', '{}', true);
  perform set_config('t.anon', public.chat_topic_allowed('user:' || v_amy::text)::text, true);

  -- Sending still works with the trigger on, and each member's topic gets one broadcast
  -- (when today's realtime.messages partition exists; realtime.send only warns otherwise).
  insert into public.messages (conversation_id, sender_id, content) values (v_conv, v_amy, 'hi') returning id into v_msg;
  insert into public.message_reactions (message_id, user_id, emoji) values (v_msg, v_ben, '🔥');
  delete from public.message_reactions where message_id = v_msg and user_id = v_ben;

  v_part := exists (
    select 1 from pg_inherits i join pg_class c on c.oid = i.inhrelid
    where i.inhparent = 'realtime.messages'::regclass and c.relname = 'messages_' || to_char(now(), 'YYYY_MM_DD')
  );
  select count(*) into v_rows from realtime.messages
  where event = 'messages.INSERT' and topic in ('user:' || v_amy::text, 'user:' || v_ben::text, 'user:' || v_cara::text)
    and payload->'new'->>'id' = v_msg::text;
  perform set_config('t.msg_broadcasts_ok', (not v_part or v_rows = 2)::text, true);
  select count(*) into v_rows from realtime.messages
  where topic = 'chat:' || v_conv::text and event in ('message_reactions.INSERT', 'message_reactions.DELETE');
  perform set_config('t.reaction_broadcasts_ok', (not v_part or v_rows = 2)::text, true);
  perform set_config('t.msg_saved', (select count(*) from public.messages where id = v_msg)::text, true);
end;
$$;

select is(current_setting('t.own_user'), 'true', 'a player may join their own user: topic');
select is(current_setting('t.other_user'), 'false', 'a player may not join someone else''s user: topic');
select is(current_setting('t.member_chat'), 'true', 'a member may join the conversation''s chat: topic');
select is(current_setting('t.outsider_chat'), 'false', 'a non-member may not join the conversation''s chat: topic');
select is(current_setting('t.bad_topic'), 'false', 'a malformed chat: topic is refused, not an error');
select is(current_setting('t.other_kind'), 'false', 'other topic kinds are refused');
select is(current_setting('t.anon'), 'false', 'signed-out callers join nothing');
select is(current_setting('t.msg_saved'), '1', 'a message still saves with the broadcast trigger on');
select is(current_setting('t.msg_broadcasts_ok'), 'true', 'a message is sent to each member''s user: topic, and nobody else''s');
select is(current_setting('t.reaction_broadcasts_ok'), 'true', 'adding and removing a reaction is sent to the chat: topic');

select * from finish();
rollback;
