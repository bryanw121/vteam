drop trigger if exists message_reactions_broadcast on public.message_reactions;
drop function if exists public.broadcast_reaction_change();
drop trigger if exists messages_broadcast on public.messages;
drop function if exists public.broadcast_message_change();
drop policy if exists "chat topics: members can listen" on realtime.messages;
drop function if exists public.chat_topic_allowed(text);

select public.unnote_migration('20261206040000_chat_broadcast.sql');
