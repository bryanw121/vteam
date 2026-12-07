-- #596: schema_fingerprint() serves a saved copy, rebuilt only when the migration ledger changes
-- or the copy is 10 minutes old; the cache table is closed to players and guests.
begin;
select plan(7);

do $$
declare v_at timestamptz;
begin
  delete from public.schema_fingerprint_cache;
  perform public.schema_fingerprint();
  select computed_at into v_at from public.schema_fingerprint_cache;
  perform public.schema_fingerprint();
  perform set_config('t.hit', ((select computed_at from public.schema_fingerprint_cache) = v_at)::text, true);

  perform public.note_migration('20991231000000_pgtap_fp.sql');
  perform public.schema_fingerprint();
  perform set_config('t.ledger', ((select computed_at from public.schema_fingerprint_cache) > v_at)::text, true);
  perform public.unnote_migration('20991231000000_pgtap_fp.sql');

  perform public.schema_fingerprint();
  update public.schema_fingerprint_cache set computed_at = clock_timestamp() - interval '11 minutes';
  select computed_at into v_at from public.schema_fingerprint_cache;
  perform public.schema_fingerprint();
  perform set_config('t.aged', ((select computed_at from public.schema_fingerprint_cache) > v_at)::text, true);
end;
$$;

select is(current_setting('t.hit'), 'true', 'a second call within 10 minutes recomputes nothing');
select is(current_setting('t.ledger'), 'true', 'a new ledger row rebuilds the copy');
select is(current_setting('t.aged'), 'true', 'a copy older than 10 minutes is rebuilt');
select is((select count(*)::int from public.schema_fingerprint_cache), 1, 'one saved copy');
select is(public.schema_fingerprint(), public.schema_fingerprint_uncached(), 'the copy equals a fresh computation');
select ok(not has_table_privilege('anon', 'public.schema_fingerprint_cache', 'select,insert,update,delete')
  and not has_table_privilege('authenticated', 'public.schema_fingerprint_cache', 'select,insert,update,delete'),
  'guests and players cannot touch the cache table');
select ok(not has_function_privilege('anon', 'public.schema_fingerprint_uncached()', 'execute')
  and has_function_privilege('anon', 'public.schema_fingerprint()', 'execute'),
  'only the cached fingerprint is callable with the anon key');

select * from finish();
rollback;
