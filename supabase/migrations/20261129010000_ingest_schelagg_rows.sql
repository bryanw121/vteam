-- Split the row-mapping body of ingest_schelagg_feed() into a pure
-- ingest_schelagg_rows(jsonb, timestamptz) helper (#150) so pgTAP tests can
-- feed fixture JSON without making outbound HTTP calls. No behavior change;
-- EXECUTE stays revoked from client roles.

create or replace function public.ingest_schelagg_rows(feed jsonb, run_at timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  n integer;
begin
  if coalesce((feed->>'feedVersion')::int, 0) <> 1 then
    raise exception 'schelagg feed: unsupported feedVersion %', feed->>'feedVersion';
  end if;
  if (feed->>'generatedAt')::timestamptz < run_at - interval '12 hours' then
    raise notice 'schelagg feed is stale (generated %); not ingesting', feed->>'generatedAt';
    return 0;
  end if;

  insert into public.external_sessions as es (
    id, source_id, region, title, venue, city, surface, session_type, level, price,
    starts_at, ends_at, signup_url, signup_label, note, canceled, verified_at, updated_at
  )
  select
    o->>'id',
    o->>'source_id',
    o->>'region',
    o->>'title',
    o->>'venue',
    nullif(o->>'city', ''),
    case when o->'attributes'->>'surface' in ('indoor', 'sand', 'grass') then o->'attributes'->>'surface' end,
    o->'attributes'->>'type',
    o->>'level',
    o->>'price',
    (o->>'starts_at')::timestamptz,
    (o->>'ends_at')::timestamptz,
    o->>'signup_url',
    o->>'signup_label',
    o->>'note',
    coalesce((o->>'canceled')::boolean, false),
    (o->>'verified_at')::date,
    run_at
  from jsonb_array_elements(coalesce(feed->'occurrences', '[]'::jsonb)) as o
  where o->>'sport' = 'volleyball'
    and coalesce(o->>'region', '') <> ''
    and coalesce(o->>'id', '') <> ''
    and coalesce(o->>'title', '') <> ''
    and coalesce(o->>'venue', '') <> ''
    and o->>'starts_at' is not null
  on conflict (id) do update set
    source_id = excluded.source_id,
    region = excluded.region,
    title = excluded.title,
    venue = excluded.venue,
    city = excluded.city,
    surface = excluded.surface,
    session_type = excluded.session_type,
    level = excluded.level,
    price = excluded.price,
    starts_at = excluded.starts_at,
    ends_at = excluded.ends_at,
    signup_url = excluded.signup_url,
    signup_label = excluded.signup_label,
    note = excluded.note,
    canceled = excluded.canceled,
    verified_at = excluded.verified_at,
    updated_at = excluded.updated_at;
  get diagnostics n = row_count;

  if n > 0 then
    delete from public.external_sessions
    where updated_at < run_at and starts_at >= run_at;
  end if;
  -- Prune sessions that started more than a week ago so the table doesn't grow forever.
  delete from public.external_sessions where starts_at < run_at - interval '7 days';
  return n;
end;
$$;

revoke all on function public.ingest_schelagg_rows(jsonb, timestamptz) from public, anon, authenticated;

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
