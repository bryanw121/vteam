-- Chat over Broadcast (Dec 6 2026).
--
-- Until now every signed-in app subscribed to Postgres changes on ALL of `messages`
-- (the chat list and unread badge) and, with a chat open, on ALL of `message_reactions`,
-- and RLS narrowed delivery. Realtime checks RLS once per subscriber for every change, on
-- a single thread, so each message cost one membership check per player online: fine at
-- 5 online, seconds of delay at a few hundred (capacity estimate, Dec 5 2026).
--
-- Now the database sends each change only to the people who should get it, with
-- realtime.send() to private topics:
--   user:<user id>          new / edited messages in any of that user's conversations
--   chat:<conversation id>  reaction changes in that conversation (the open chat)
-- Realtime Authorization (RLS on realtime.messages) lets a signed-in player join only
-- their own user: topic and the chat: topics of conversations they are a member of
-- (chat_topic_allowed). There is no INSERT policy, so clients can't send to them.
--
-- The payload is the Postgres-change shape the app already reads:
-- { eventType, new, old }, event name '<table>.<OPERATION>'.
-- A failed broadcast never fails the write: realtime.send() only warns, and the
-- triggers catch anything else. The app refetches on reconnect as before.
-- Additive: older builds keep their Postgres-changes subscriptions until they update.

-- Who may join a private chat topic.
create or replace function public.chat_topic_allowed(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or p_topic is null then
    return false;
  end if;
  if p_topic = 'user:' || v_uid::text then
    return true;
  end if;
  if p_topic ~ '^chat:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return exists (
      select 1 from public.conversation_members
      where conversation_id = substring(p_topic from 6)::uuid and user_id = v_uid
    );
  end if;
  return false;
end;
$$;

revoke all on function public.chat_topic_allowed(text) from public, anon;
grant execute on function public.chat_topic_allowed(text) to authenticated;

drop policy if exists "chat topics: members can listen" on realtime.messages;
create policy "chat topics: members can listen"
  on realtime.messages
  for select
  to authenticated
  using (realtime.messages.extension = 'broadcast' and public.chat_topic_allowed(realtime.topic()));

-- New and edited messages → every member's user: topic.
create or replace function public.broadcast_message_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payload jsonb := jsonb_build_object('eventType', tg_op, 'new', to_jsonb(new), 'old', null);
  v_member uuid;
begin
  for v_member in
    select user_id from public.conversation_members where conversation_id = new.conversation_id
  loop
    perform realtime.send(v_payload, 'messages.' || tg_op, 'user:' || v_member::text, true);
  end loop;
  return null;
exception when others then
  raise warning 'broadcast_message_change: %', sqlerrm;
  return null;
end;
$$;

revoke all on function public.broadcast_message_change() from public, anon, authenticated;

drop trigger if exists messages_broadcast on public.messages;
create trigger messages_broadcast
  after insert or update on public.messages
  for each row execute function public.broadcast_message_change();

-- Reaction changes → the conversation's chat: topic.
create or replace function public.broadcast_reaction_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_message uuid := case when tg_op = 'DELETE' then old.message_id else new.message_id end;
  v_conversation uuid;
begin
  select conversation_id into v_conversation from public.messages where id = v_message;
  if v_conversation is not null then
    perform realtime.send(
      jsonb_build_object(
        'eventType', tg_op,
        'new', case when tg_op = 'DELETE' then null else to_jsonb(new) end,
        'old', case when tg_op = 'INSERT' then null else to_jsonb(old) end
      ),
      'message_reactions.' || tg_op,
      'chat:' || v_conversation::text,
      true
    );
  end if;
  return null;
exception when others then
  raise warning 'broadcast_reaction_change: %', sqlerrm;
  return null;
end;
$$;

revoke all on function public.broadcast_reaction_change() from public, anon, authenticated;

drop trigger if exists message_reactions_broadcast on public.message_reactions;
create trigger message_reactions_broadcast
  after insert or update or delete on public.message_reactions
  for each row execute function public.broadcast_reaction_change();

select public.note_migration('20261206040000_chat_broadcast.sql');
