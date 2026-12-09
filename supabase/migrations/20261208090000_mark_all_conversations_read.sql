-- Read all chats at once (Dec 8 2026): the Chat list's "Mark all read". One call marks every
-- conversation of the caller's that has a message from someone else since their last read, and
-- returns how many it marked. Rows already read aren't touched, so their membership row (and its
-- realtime update) stays quiet.
create or replace function public.mark_all_conversations_read()
returns integer
language sql
security definer
set search_path = public, pg_temp
as $$
  with marked as (
    update conversation_members cm
    set last_read_at = now()
    where cm.user_id = auth.uid()
      and exists (
        select 1 from messages m
        where m.conversation_id = cm.conversation_id
          and m.sender_id <> cm.user_id
          and m.deleted_at is null
          and m.created_at > coalesce(cm.last_read_at, '-infinity'::timestamptz)
      )
    returning 1
  )
  select count(*)::integer from marked;
$$;

revoke execute on function public.mark_all_conversations_read() from public, anon;
grant execute on function public.mark_all_conversations_read() to authenticated;

select public.note_migration('20261208090000_mark_all_conversations_read.sql');
