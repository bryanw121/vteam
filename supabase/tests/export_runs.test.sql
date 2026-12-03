-- Export to Google: export_reader only reads (and marks that it ran), and a stopped export is
-- reported by health_problems() once it has run at least once.
begin;
select plan(7);

select ok(not has_table_privilege('export_reader', 'public.profiles', 'insert,update,delete'), 'export_reader cannot write player rows');
select ok(has_table_privilege('export_reader', 'public.app_events', 'select'), 'export_reader reads usage events');
select ok(not has_table_privilege('authenticated', 'public.export_runs', 'select'), 'players cannot see export runs');

delete from public.export_runs;
select ok(not exists (select 1 from public.health_problems(false) where check_name like 'export:%'), 'no export ever ran: nothing reported');

select public.note_export_run('nightly', 'test');
update public.export_runs set last_ok_at = now() - interval '3 days' where kind = 'nightly';
select ok(exists (select 1 from public.health_problems(false) where check_name = 'export: BigQuery nightly'), 'nightly export missing for 3 days is reported');

select public.note_export_run('nightly');
select ok(not exists (select 1 from public.health_problems(false) where check_name like 'export:%'), 'a fresh run clears it');

select throws_ok($$select public.note_export_run('hourly')$$, '22023', null, 'unknown kinds are refused');

select * from finish();
rollback;
