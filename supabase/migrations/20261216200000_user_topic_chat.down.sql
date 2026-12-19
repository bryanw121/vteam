drop trigger if exists chat_silences_broadcast on public.chat_silences;
drop function if exists public.broadcast_silence_change();
drop trigger if exists conversation_members_broadcast on public.conversation_members;
drop function if exists public.broadcast_read_mark();

select public.unnote_migration('20261216200000_user_topic_chat.sql');
