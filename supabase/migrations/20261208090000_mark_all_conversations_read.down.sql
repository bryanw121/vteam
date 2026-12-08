drop function if exists public.mark_all_conversations_read();

select public.unnote_migration('20261208090000_mark_all_conversations_read.sql');
