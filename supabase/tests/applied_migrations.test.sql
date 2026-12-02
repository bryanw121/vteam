-- The migration ledger (#439 guard): files record themselves, the drift check reads the names.
-- Rows aren't checked here: CI's database is beta's schema without its rows (schema-drift checks
-- live's and beta's recorded names instead).
begin;
select plan(4);

do $$
declare v_err text;
begin
  perform public.note_migration('20991231000000_pgtap_example.sql');
  perform public.note_migration('20991231000000_pgtap_example.sql'); -- applying twice is fine
  perform set_config('t.noted', (select count(*)::text from public.applied_migrations where name = '20991231000000_pgtap_example.sql'), true);
  perform set_config('t.listed', ('20991231000000_pgtap_example.sql' = any(public.applied_migration_names()))::text, true);
  perform public.unnote_migration('20991231000000_pgtap_example.sql');
  perform set_config('t.unnoted', (not ('20991231000000_pgtap_example.sql' = any(public.applied_migration_names())))::text, true);
  perform tests.as_user(tests.create_user('ledger_player'));
  begin
    perform public.note_migration('20991231000001_sneaky.sql');
    v_err := 'ran';
  exception when others then v_err := sqlstate;
  end;
  reset role;
  perform set_config('t.client', v_err, true);
end;
$$;

select is(current_setting('t.noted'), '1', 'a file applied twice is recorded once');
select is(current_setting('t.listed'), 'true', 'the drift check sees recorded names');
select is(current_setting('t.unnoted'), 'true', 'a rollback removes its name');
select is(current_setting('t.client'), '42501', 'players cannot record migrations');

select * from finish();
rollback;
