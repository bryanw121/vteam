-- Undo 20261212070000_block_direct_messages.sql.
drop trigger if exists zz_blocked_direct_message on public.messages;
drop function if exists public.reject_blocked_direct_message();

select public.unnote_migration('20261212070000_block_direct_messages.sql');
