-- vteam reads Skelly through its API with a partner key instead of GitHub Pages (Skelly #330,
-- approved Dec 4 2026): Skelly is moving its data behind /v1 (counted, limited, paged) and will
-- stop publishing whole-city files to Pages. Two imports change, nothing they write does:
--   ingest_schelagg_feed()      every city's volleyball sessions: /v1/sessions, page by page
--   ingest_schelagg_programs()  every city's leagues and tournaments: /v1/programs
-- The row mapping is unchanged (ingest_schelagg_rows, and ingest_schelagg_program_rows split out
-- here the same way so pgTAP can feed it fixtures). A failed page fails the whole run, so a half
-- read never deletes rows.
--
-- The key is made here, in Vault, and never leaves the database: Skelly stores only its sha256
-- (skelly_api_key_hash(), service only; registered in Skelly's api_keys as a partner key).

/** The partner key, made on first use (sk_ + 32 url-safe characters, the shape Skelly checks). */
create or replace function public.skelly_api_key()
returns text
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'skelly_api_key';
  if k is null then
    k := 'sk_' || translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_');
    perform vault.create_secret(k, 'skelly_api_key', 'Skelly /v1 partner key: its sha256 is in Skelly''s api_keys (#330)');
  end if;
  return k;
end;
$$;
revoke all on function public.skelly_api_key() from public, anon, authenticated;

/** What Skelly stores for the key (sha256, hex). Service only: register it once per project. */
create or replace function public.skelly_api_key_hash()
returns text
language sql
security definer
set search_path = public, extensions
as $$
  select encode(extensions.digest(public.skelly_api_key(), 'sha256'), 'hex')
$$;
revoke all on function public.skelly_api_key_hash() from public, anon, authenticated;

select public.skelly_api_key();

/** GET https://skellyevents.com/v1/<path> with the key: the answer as jsonb, or an exception. */
create or replace function public.skelly_v1(path text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  res extensions.http_response;
  url constant text := 'https://skellyevents.com/v1/' || path;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '20000');
  select * into res from extensions.http((
    'GET', url, array[extensions.http_header('authorization', 'Bearer ' || public.skelly_api_key())], null, null
  )::extensions.http_request);
  if res.status <> 200 then
    raise exception 'skelly /v1: HTTP % from %', res.status, regexp_replace(url, '\?.*$', '');
  end if;
  return res.content::jsonb;
end;
$$;
revoke all on function public.skelly_v1(text) from public, anon, authenticated;

/** Every page of a /v1 list: { generatedAt, data: [...] }. At most 40 pages. */
create or replace function public.skelly_v1_all(path text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  page jsonb;
  rows jsonb := '[]'::jsonb;
  cursor_ text;
  generated text;
  n int := 0;
begin
  loop
    page := public.skelly_v1(path || case when cursor_ is null then '' else '&cursor=' || cursor_ end);
    generated := coalesce(generated, page->>'generatedAt');
    rows := rows || coalesce(page->'data', '[]'::jsonb);
    cursor_ := page->>'next';
    n := n + 1;
    exit when cursor_ is null;
    if n >= 40 then raise exception 'skelly /v1: more than 40 pages for %', regexp_replace(path, '\?.*$', ''); end if;
  end loop;
  return jsonb_build_object('generatedAt', generated, 'data', rows);
end;
$$;
revoke all on function public.skelly_v1_all(text) from public, anon, authenticated;

/** Skelly's cities (/v1 lists them; a new city needs nothing here). */
create or replace function public.skelly_cities()
returns setof text
language sql
security definer
set search_path = public
as $$
  select jsonb_array_elements_text(coalesce(public.skelly_v1('')->'cities', '[]'::jsonb))
$$;
revoke all on function public.skelly_cities() from public, anon, authenticated;

create or replace function public.ingest_schelagg_feed()
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  city text;
  got jsonb;
  occ jsonb := '[]'::jsonb;
  generated timestamptz;
  -- /v1 clips the window to what the key may see (60 days for a partner).
  until_ date := (now() at time zone 'UTC')::date + 70;
begin
  for city in select public.skelly_cities() loop
    got := public.skelly_v1_all(format('sessions?city=%s&sport=volleyball&to=%s&limit=500', city, until_));
    occ := occ || (got->'data');
    generated := least(generated, (got->>'generatedAt')::timestamptz);
    if generated is null then generated := (got->>'generatedAt')::timestamptz; end if;
  end loop;
  if generated is null then
    raise notice 'skelly sessions: no generatedAt; not ingesting';
    return 0;
  end if;
  return public.ingest_schelagg_rows(
    jsonb_build_object('feedVersion', 1, 'generatedAt', generated, 'occurrences', occ), now());
end;
$$;
revoke all on function public.ingest_schelagg_feed() from public, anon, authenticated;

/** The programs mapping, split out of ingest_schelagg_programs() (pgTAP feeds it fixtures). */
create or replace function public.ingest_schelagg_program_rows(feed jsonb, run_at timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  n integer;
begin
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
revoke all on function public.ingest_schelagg_program_rows(jsonb, timestamptz) from public, anon, authenticated;

create or replace function public.ingest_schelagg_programs()
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  city text;
  got jsonb;
  progs jsonb := '{}'::jsonb;   -- by id: a statewide series comes once per city of its state
  generated timestamptz;
begin
  for city in select public.skelly_cities() loop
    got := public.skelly_v1_all(format('programs?city=%s&sport=volleyball&limit=500', city));
    select progs || coalesce(jsonb_object_agg(p->>'id', p), '{}'::jsonb) into progs
    from jsonb_array_elements(got->'data') p where coalesce(p->>'id', '') <> '';
    generated := coalesce(least(generated, (got->>'generatedAt')::timestamptz), (got->>'generatedAt')::timestamptz);
  end loop;
  if generated is null then
    raise notice 'skelly programs: no build yet; not ingesting';
    return 0;
  end if;
  return public.ingest_schelagg_program_rows(jsonb_build_object(
    'feedVersion', 1, 'generatedAt', generated,
    'programs', coalesce((select jsonb_agg(v) from jsonb_each(progs) as e(k, v)), '[]'::jsonb)), now());
end;
$$;
revoke all on function public.ingest_schelagg_programs() from public, anon, authenticated;

select public.note_migration('20261207000000_skelly_partner_key.sql');
