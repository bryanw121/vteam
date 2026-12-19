-- One chat channel per player (#731).
--
-- Every signed-in app still kept two Postgres-changes subscriptions open: its own read marks
-- (conversation_members, so a chat read on one device clears the badge on another) and its own
-- blocked list (chat_silences). While anyone has one, Realtime reads the change log about 10 times a
-- second (30% of live's database time since Nov 13 2026) and checks every change on those tables once
-- per player online.
--
-- The database now sends both to the player's private user:<id> topic, where their messages have come
-- since 20261206040000_chat_broadcast.sql. chat_topic_allowed already lets a player join only their own,
-- so no policy changes. Same payload shape: { eventType, new, old }, event '<table>.<OPERATION>'.
-- A failed broadcast never fails the write. Additive: older builds keep their subscriptions, and the
-- publication stays until none is left.

create or replace function public.broadcast_read_mark()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform realtime.send(
    jsonb_build_object('eventType', 'UPDATE', 'new', to_jsonb(new), 'old', null),
    'conversation_members.UPDATE',
    'user:' || new.user_id::text,
    true
  );
  return null;
exception when others then
  raise warning 'broadcast_read_mark: %', sqlerrm;
  return null;
end;
$$;

revoke all on function public.broadcast_read_mark() from public, anon, authenticated;

drop trigger if exists conversation_members_broadcast on public.conversation_members;
create trigger conversation_members_broadcast
  after update on public.conversation_members
  for each row
  when (old.last_read_at is distinct from new.last_read_at)
  execute function public.broadcast_read_mark();

-- Only the player who blocked hears about it, never the person blocked.
create or replace function public.broadcast_silence_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
begin
  perform realtime.send(
    jsonb_build_object(
      'eventType', tg_op,
      'new', case when tg_op = 'DELETE' then null else to_jsonb(new) end,
      'old', case when tg_op = 'INSERT' then null else to_jsonb(old) end
    ),
    'chat_silences.' || tg_op,
    'user:' || v_owner::text,
    true
  );
  return null;
exception when others then
  raise warning 'broadcast_silence_change: %', sqlerrm;
  return null;
end;
$$;

revoke all on function public.broadcast_silence_change() from public, anon, authenticated;

drop trigger if exists chat_silences_broadcast on public.chat_silences;
create trigger chat_silences_broadcast
  after insert or delete on public.chat_silences
  for each row execute function public.broadcast_silence_change();

select public.note_migration('20261216200000_user_topic_chat.sql');
