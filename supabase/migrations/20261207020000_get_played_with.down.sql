-- Undo 20261207020000_get_played_with.sql.
drop function if exists public.get_played_with(uuid, int, int);

select public.unnote_migration('20261207020000_get_played_with.sql');
