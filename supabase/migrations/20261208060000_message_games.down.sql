drop index if exists public.messages_event_id_idx;
alter table public.messages drop column if exists event_id;

select public.unnote_migration('20261208060000_message_games.sql');
