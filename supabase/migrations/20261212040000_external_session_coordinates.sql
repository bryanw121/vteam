-- Outside sessions get coordinates (#660, step 2 of the map; Skelly's feed carries `lat` / `lng` since
-- bryanw121/skelly#415): `external_sessions.latitude` / `.longitude` (null when the venue has none),
-- filled by ingest_schelagg_rows and returned by get_feed_span, so the map pins come from the rows the
-- list already loads (no new read). Expand only: two nullable columns, two function bodies.

alter table public.external_sessions
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

comment on column public.external_sessions.latitude is 'The venue''s latitude from Skelly''s feed (#660); null when unknown.';
comment on column public.external_sessions.longitude is 'The venue''s longitude from Skelly''s feed (#660); null when unknown.';

CREATE OR REPLACE FUNCTION public.ingest_schelagg_rows(feed jsonb, run_at timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
    starts_at, ends_at, signup_url, signup_label, note, canceled, verified_at, updated_at,
    latitude, longitude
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
    run_at,
    -- The venue's coordinates (Skelly #415, vteam #660), only when the feed gives numbers.
    case when jsonb_typeof(o->'lat') = 'number' then (o->>'lat')::double precision end,
    case when jsonb_typeof(o->'lng') = 'number' then (o->>'lng')::double precision end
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
    updated_at = excluded.updated_at,
    latitude = excluded.latitude,
    longitude = excluded.longitude;
  get diagnostics n = row_count;

  if n > 0 then
    delete from public.external_sessions
    where updated_at < run_at and starts_at >= run_at;
  end if;
  -- Prune sessions that started more than a week ago so the table doesn't grow forever.
  delete from public.external_sessions where starts_at < run_at - interval '7 days';
  return n;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_feed_span(p_start timestamp with time zone, p_end timestamp with time zone, p_external_updated_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with
  me as (
    select auth.uid() as uid
  ),
  span_events as (
    select e.*
    from events e
    where e.event_date >= (p_start at time zone 'UTC')
      and e.event_date < (p_end at time zone 'UTC')
      and e.cancelled_at is null
  ),
  event_json as (
    select
      e.event_date,
      jsonb_build_object(
        'id', e.id,
        'created_by', e.created_by,
        'club_id', e.club_id,
        'title', e.title,
        'location', e.location,
        'event_date', e.event_date,
        'duration_minutes', e.duration_minutes,
        'max_attendees', e.max_attendees,
        'created_at', e.created_at,
        'price', e.price,
        'requires_approval', e.requires_approval,
        'surface', e.surface,
        'latitude', e.latitude,
        'longitude', e.longitude,
        'profiles', (
          select jsonb_build_object(
            'id', p.id, 'username', p.username, 'first_name', p.first_name,
            'last_name', p.last_name, 'avatar_url', p.avatar_url
          )
          from profiles p
          where p.id = e.created_by
        ),
        'event_attendees_attending', jsonb_build_array(jsonb_build_object(
          'count', (select count(*) from event_attendees_attending a where a.event_id = e.id)
        )),
        'event_guests_attending', jsonb_build_array(jsonb_build_object(
          'count', (select count(*) from event_guests_attending g where g.event_id = e.id)
        )),
        'event_attendees_waitlisted', jsonb_build_array(jsonb_build_object(
          'count', (select count(*) from event_attendees_waitlisted w where w.event_id = e.id)
        )),
        'event_tags', coalesce((
          select jsonb_agg(jsonb_build_object(
            'tag_id', et.tag_id,
            'tags', (
              select jsonb_build_object(
                'id', t.id, 'name', t.name, 'category', t.category, 'display_order', t.display_order
              )
              from tags t
              where t.id = et.tag_id
            )
          ))
          from event_tags et
          where et.event_id = e.id
        ), '[]'::jsonb),
        'clubs', (
          select jsonb_build_object('id', c.id, 'name', c.name, 'avatar_url', c.avatar_url, 'colors', c.colors, 'color_layout', c.color_layout)
          from clubs c
          where c.id = e.club_id
        )
      )
      || case
           when (select uid from me) is null then '{}'::jsonb
           else jsonb_build_object('my_attendance', coalesce((
             select jsonb_agg(jsonb_build_object('user_id', ea.user_id, 'status', ea.status))
             from event_attendees ea
             where ea.event_id = e.id
               and ea.user_id = (select uid from me)
           ), '[]'::jsonb))
         end as item
    from span_events e
  ),
  tournament_json as (
    select
      t.start_date,
      jsonb_build_object(
        'id', t.id,
        'created_by', t.created_by,
        'club_id', t.club_id,
        'title', t.title,
        'location', t.location,
        'start_date', t.start_date,
        'max_teams', t.max_teams,
        'price', t.price,
        'skill_levels', t.skill_levels,
        'status', t.status,
        'created_at', t.created_at,
        'profiles', (
          select jsonb_build_object(
            'id', p.id, 'username', p.username, 'first_name', p.first_name,
            'last_name', p.last_name, 'avatar_url', p.avatar_url
          )
          from profiles p
          where p.id = t.created_by
        ),
        'clubs', (
          select jsonb_build_object('id', c.id, 'name', c.name, 'avatar_url', c.avatar_url, 'colors', c.colors, 'color_layout', c.color_layout)
          from clubs c
          where c.id = t.club_id
        )
      ) as item
    from tournaments t
    where t.start_date >= p_start
      and t.start_date < p_end
      and t.status <> 'draft'
      and t.status <> 'cancelled'
  ),
  external_json as (
    select
      s.starts_at,
      jsonb_build_object(
        'id', s.id,
        'source_id', s.source_id,
        'region', s.region,
        'title', s.title,
        'venue', s.venue,
        'city', s.city,
        'surface', s.surface,
        'session_type', s.session_type,
        'level', s.level,
        'price', s.price,
        'starts_at', s.starts_at,
        'ends_at', s.ends_at,
        'signup_url', s.signup_url,
        'signup_label', s.signup_label,
        'note', s.note,
        'verified_at', s.verified_at,
        'latitude', s.latitude,
        'longitude', s.longitude
      ) as item
    from external_sessions s
    where s.starts_at >= p_start
      and s.starts_at < p_end
      and s.canceled = false
      and s.updated_at >= coalesce(p_external_updated_since, now() - interval '12 hours')
  ),
  preview_json as (
    select jsonb_build_object(
      'event_id', ranked.event_id,
      'user_id', ranked.user_id,
      'username', p.username,
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url
    ) as item
    from (
      select
        ea.event_id,
        ea.user_id,
        ea.joined_at,
        row_number() over (partition by ea.event_id order by ea.joined_at asc) as rn
      from event_attendees ea
      where ea.status = 'attending'
        and ea.event_id in (select id from span_events)
    ) ranked
    join profiles p on p.id = ranked.user_id
    where ranked.rn <= 3
  )
  select jsonb_build_object(
    'events',      coalesce((select jsonb_agg(item order by event_date) from event_json), '[]'::jsonb),
    'tournaments', coalesce((select jsonb_agg(item order by start_date) from tournament_json), '[]'::jsonb),
    'external',    coalesce((select jsonb_agg(item order by starts_at) from external_json), '[]'::jsonb),
    'previews',    coalesce((select jsonb_agg(item) from preview_json), '[]'::jsonb)
  );
$function$;

select public.note_migration('20261212040000_external_session_coordinates.sql');
