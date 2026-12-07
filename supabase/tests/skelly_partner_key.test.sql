-- vteam reads Skelly through /v1 with a partner key (Skelly #330). The key is made in Vault
-- (sk_ + 32 url-safe characters, the shape Skelly checks); Skelly stores only its sha256. The
-- programs mapping, split out of the import, takes volleyball leagues and tournaments and skips a
-- stale build.
begin;
select plan(8);

-- The test database is a schema-only copy of beta: make the key here if the copy has none.
select vault.create_secret('sk_' || translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_'), 'skelly_api_key')
where not exists (select 1 from vault.secrets where name = 'skelly_api_key');

select matches(public.skelly_api_key(), '^sk_[A-Za-z0-9_-]{32}$', 'the key has the shape Skelly accepts');
select is(public.skelly_api_key(), public.skelly_api_key(), 'made once, then the same key');
select matches(public.skelly_api_key_hash(), '^[0-9a-f]{64}$', 'Skelly gets a sha256, never the key');

do $$
declare
  v_now timestamptz := now();
  v_at text := to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  v_feed jsonb := jsonb_build_object('feedVersion', 1, 'generatedAt', v_at, 'programs', jsonb_build_array(
    jsonb_build_object('id', 'pgtap-league', 'source_id', 'test', 'kind', 'league', 'sport', 'volleyball',
      'region', 'austin', 'state', 'TX', 'title', 'Test league', 'org', 'Test org', 'starts_on', '2027-01-10'),
    jsonb_build_object('id', 'pgtap-pickle', 'source_id', 'test', 'kind', 'league', 'sport', 'pickleball',
      'region', 'austin', 'title', 'Pickle league', 'org', 'Test org')));
  v_stale jsonb := jsonb_build_object('feedVersion', 1,
    'generatedAt', to_char((v_now - interval '24 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'programs', '[]'::jsonb);
begin
  perform set_config('test.prog_n', public.ingest_schelagg_program_rows(v_feed, v_now)::text, true);
  perform set_config('test.prog_stale', public.ingest_schelagg_program_rows(v_stale, v_now)::text, true);
end;
$$;

select is(current_setting('test.prog_n')::int, 1, 'imports the volleyball league only');
select ok(exists(select 1 from public.external_programs where id = 'pgtap-league' and starts_on = '2027-01-10'), 'the league is mapped');
select is(current_setting('test.prog_stale')::int, 0, 'skips a build older than 18 hours');

-- The key goes in x-api-key (an Authorization header from here never reached Skelly, Dec 7 2026),
-- and the city list is /v1 with no trailing slash.
select ok(pg_get_functiondef('public.skelly_v1(text)'::regprocedure) like '%''x-api-key''%', 'sends the key as x-api-key');
select ok(pg_get_functiondef('public.skelly_v1(text)'::regprocedure) not like '%''authorization''%', 'never as an Authorization header');

select * from finish();
rollback;
