-- App Review 1.2: blocking someone stops them reaching you. A block is a chat_silences row
-- (user_id blocked silenced_user_id). The app already hides a blocked person's messages,
-- comments and posts from the blocker, and friend requests are refused (send_friend_request).
-- This refuses a direct message from someone the other member of that DM has blocked:
-- 'blocked_by_recipient' (SQLSTATE PT403, HTTP 403). Club chats are unchanged (the blocker
-- doesn't see their messages there). Only signed-in players' sends are checked.

create or replace function public.reject_blocked_direct_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if exists (
    select 1
      from public.conversations c
      join public.conversation_members m on m.conversation_id = c.id and m.user_id <> new.sender_id
      join public.chat_silences s on s.user_id = m.user_id and s.silenced_user_id = new.sender_id
     where c.id = new.conversation_id and c.type = 'dm'
  ) then
    raise exception 'blocked_by_recipient' using errcode = 'PT403';
  end if;
  return new;
end;
$$;
revoke execute on function public.reject_blocked_direct_message() from public, anon, authenticated;

drop trigger if exists zz_blocked_direct_message on public.messages;
create trigger zz_blocked_direct_message before insert on public.messages
  for each row execute function public.reject_blocked_direct_message();

select public.note_migration('20261212070000_block_direct_messages.sql');
