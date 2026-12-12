begin;
select plan(6);

do $$
declare
  v_now timestamptz := now();
  v_feed jsonb := jsonb_build_object(
    'feedVersion', 1,
    'generatedAt', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'occurrences', jsonb_build_array(
      jsonb_build_object(
        'id', 'pgtap-austin-vb-1',
        'source_id', 'test',
        'sport', 'volleyball',
        'region', 'austin',
        'title', 'Test Austin VB',
        'venue', 'Test Gym',
        'starts_at', to_char((v_now + interval '1 day') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'attributes', jsonb_build_object('surface', 'indoor', 'type', 'Open play'),
        'lat', 30.4012, 'lng', -97.7254
      ),
      jsonb_build_object(
        'id', 'pgtap-other-sport',
        'source_id', 'test',
        'sport', 'pickleball',
        'region', 'austin',
        'title', 'Pickleball',
        'venue', 'Park',
        'starts_at', to_char((v_now + interval '1 day') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      )
    )
  );
  v_stale jsonb := jsonb_build_object(
    'feedVersion', 1,
    'generatedAt', to_char((v_now - interval '24 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'occurrences', jsonb_build_array()
  );
  v_n int;
  v_stale_n int;
  v_has_vb boolean;
  v_has_other boolean;
begin
  v_n := public.ingest_schelagg_rows(v_feed, v_now);
  v_stale_n := public.ingest_schelagg_rows(v_stale, v_now);
  select exists(select 1 from public.external_sessions where id = 'pgtap-austin-vb-1') into v_has_vb;
  select exists(select 1 from public.external_sessions where id = 'pgtap-other-sport') into v_has_other;

  perform set_config('test.schelagg_n', v_n::text, true);
  perform set_config('test.schelagg_stale', v_stale_n::text, true);
  perform set_config('test.schelagg_vb', v_has_vb::text, true);
  perform set_config('test.schelagg_other', v_has_other::text, true);
  -- #660: the venue's coordinates are kept and served with the feed row.
  perform set_config('test.schelagg_coords', (select latitude || ',' || longitude from public.external_sessions where id = 'pgtap-austin-vb-1'), true);
  perform set_config('test.schelagg_feed_coords', (
    select x->>'latitude' || ',' || (x->>'longitude')
      from jsonb_array_elements(public.get_feed_span(v_now, v_now + interval '3 days', v_now - interval '1 hour')->'external') x
     where x->>'id' = 'pgtap-austin-vb-1'), true);
end;
$$;

select is(current_setting('test.schelagg_n')::int, 1, 'ingests only matching volleyball/austin rows');
select is(current_setting('test.schelagg_stale')::int, 0, 'skips feeds older than 12 hours');
select is(current_setting('test.schelagg_vb')::boolean, true, 'upserts matching volleyball row');
select is(current_setting('test.schelagg_other')::boolean, false, 'ignores non-volleyball rows');
select is(current_setting('test.schelagg_coords'), '30.4012,-97.7254', 'keeps the venue coordinates (#660)');
select is(current_setting('test.schelagg_feed_coords'), '30.4012,-97.7254', 'get_feed_span returns them');

select * from finish();
rollback;
