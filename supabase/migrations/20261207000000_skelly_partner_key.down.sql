-- Back to GitHub Pages (the definitions before 20261207000000_skelly_partner_key.sql).
drop function if exists public.ingest_schelagg_program_rows(jsonb, timestamptz);
drop function if exists public.skelly_cities();
drop function if exists public.skelly_v1_all(text);
drop function if exists public.skelly_v1(text);
drop function if exists public.skelly_api_key_hash();
drop function if exists public.skelly_api_key();
delete from vault.secrets where name = 'skelly_api_key';

create or replace function public.ingest_schelagg_feed()
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  feed_url constant text := 'https://bryanw121.github.io/skelly/data/occurrences.json';
  res extensions.http_response;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '20000');
  select * into res from extensions.http_get(feed_url);
  if res.status <> 200 then
    raise exception 'schelagg feed: HTTP % from %', res.status, feed_url;
  end if;
  return public.ingest_schelagg_rows(res.content::jsonb, now());
end;
$$;

revoke all on function public.ingest_schelagg_feed() from public, anon, authenticated;

create or replace function public.ingest_schelagg_programs()
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  feed_url constant text := 'https://bryanw121.github.io/skelly/data/programs.json';
  res extensions.http_response;
  feed jsonb;
  run_at timestamptz := now();
  n integer;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '20000');
  select * into res from extensions.http_get(feed_url);
  if res.status <> 200 then
    raise exception 'schelagg programs: HTTP % from %', res.status, feed_url;
  end if;
  feed := res.content::jsonb;
  if coalesce((feed->>'feedVersion')::int, 0) <> 1 then
    raise exception 'schelagg programs: unsupported feedVersion %', feed->>'feedVersion';
  end if;
  if (feed->>'generatedAt')::timestamptz < run_at - interval '18 hours' then
    raise notice 'schelagg programs feed is stale (generated %); not ingesting', feed->>'generatedAt';
    return 0;
  end if;

  insert into public.external_programs as ep (
    id, source_id, kind, surface, region, state, series, org, title, venue, city, address, lat, lng,
    format, divisions, starts_on, ends_on, weekdays, registration_opens, registration_deadline, waitlist_on,
    team_price, individual_price, price_note, price_changes_on, status, signup_url, source_url, checked_at, updated_at
  )
  select
    p->>'id',
    p->>'source_id',
    p->>'kind',
    case when p->>'surface' in ('indoor', 'sand', 'grass') then p->>'surface' end,
    nullif(p->>'region', ''),
    nullif(p->>'state', ''),
    nullif(p->>'series', ''),
    p->>'org',
    p->>'title',
    nullif(p->>'venue', ''),
    nullif(p->>'city', ''),
    nullif(p->>'address', ''),
    case when jsonb_typeof(p->'lat') = 'number' then (p->>'lat')::double precision end,
    case when jsonb_typeof(p->'lng') = 'number' then (p->>'lng')::double precision end,
    nullif(p->>'format', ''),
    case when jsonb_typeof(p->'divisions') = 'array' then p->'divisions' else '[]'::jsonb end,
    public.schelagg_safe_date(p->>'starts_on'),
    public.schelagg_safe_date(p->>'ends_on'),
    case when jsonb_typeof(p->'weekdays') = 'array'
      then array(select jsonb_array_elements_text(p->'weekdays')) else '{}'::text[] end,
    public.schelagg_safe_date(p->>'registration_opens'),
    public.schelagg_safe_date(p->>'registration_deadline'),
    public.schelagg_safe_date(p->>'waitlist_on'),
    nullif(p->>'team_price', ''),
    nullif(p->>'individual_price', ''),
    nullif(p->>'price_note', ''),
    public.schelagg_safe_date(p->>'price_changes_on'),
    case when p->>'status' in ('open', 'waitlist', 'full', 'closed') then p->>'status' end,
    case when p->>'signup_url' like 'https://%' then p->>'signup_url' end,
    case when p->>'source_url' like 'https://%' then p->>'source_url' end,
    case when p->>'checked_at' ~ '^\d{4}-\d{2}-\d{2}T' then (p->>'checked_at')::timestamptz end,
    run_at
  from jsonb_array_elements(coalesce(feed->'programs', '[]'::jsonb)) as p
  where p->>'sport' = 'volleyball'
    and p->>'kind' in ('league', 'tournament')
    -- Rows missing a required field are skipped, so one bad row can't fail the whole import.
    and coalesce(p->>'id', '') <> ''
    and coalesce(p->>'source_id', '') <> ''
    and coalesce(p->>'title', '') <> ''
    and coalesce(p->>'org', '') <> ''
  on conflict (id) do update set
    source_id = excluded.source_id, kind = excluded.kind, surface = excluded.surface,
    region = excluded.region, state = excluded.state, series = excluded.series, org = excluded.org,
    title = excluded.title, venue = excluded.venue, city = excluded.city, address = excluded.address,
    lat = excluded.lat, lng = excluded.lng, format = excluded.format, divisions = excluded.divisions,
    starts_on = excluded.starts_on, ends_on = excluded.ends_on, weekdays = excluded.weekdays,
    registration_opens = excluded.registration_opens, registration_deadline = excluded.registration_deadline,
    waitlist_on = excluded.waitlist_on, team_price = excluded.team_price, individual_price = excluded.individual_price,
    price_note = excluded.price_note, price_changes_on = excluded.price_changes_on, status = excluded.status,
    signup_url = excluded.signup_url, source_url = excluded.source_url, checked_at = excluded.checked_at,
    updated_at = excluded.updated_at;
  get diagnostics n = row_count;

  -- Rows no longer in the feed are gone (past deadline, or removed by the organizer).
  if n > 0 then
    delete from public.external_programs where updated_at < run_at;
  end if;
  return n;
end;
$$;

revoke all on function public.ingest_schelagg_programs() from public, anon, authenticated;

select public.unnote_migration('20261207000000_skelly_partner_key.sql');
