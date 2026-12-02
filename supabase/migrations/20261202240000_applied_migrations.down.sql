-- Undo 20261202240000_applied_migrations.sql.
select public.unnote_migration('20261202240000_applied_migrations.sql');
drop function if exists public.applied_migration_names();
drop function if exists public.unnote_migration(text);
drop function if exists public.note_migration(text);
drop table if exists public.applied_migrations;
