-- #557: saved Events filters, kept in the player's private settings (owner-only RLS like the rest
-- of user_settings), up to 10. Each is {id, name, filters: {type, surface, hosts}, notify}; hosts are
-- 'c:<club id>', 'h:<host id>' or 'v:<venue>' (outside organizers, never notified). With notify on and a
-- club or host named, new game alerts tell the player about new vteam games that match.
alter table public.user_settings
  add column if not exists saved_feed_filters jsonb not null default '[]'::jsonb;
alter table public.user_settings drop constraint if exists user_settings_saved_feed_filters_check;
alter table public.user_settings add constraint user_settings_saved_feed_filters_check
  check (jsonb_typeof(saved_feed_filters) = 'array' and jsonb_array_length(saved_feed_filters) <= 10);

CREATE OR REPLACE FUNCTION public.new_game_alert_text(p_source text, p_source_name text, p_count integer, p_title text, p_location text, p_starts_at timestamp with time zone, p_going integer, p_max integer)
 RETURNS TABLE(title text, body text)
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  local_start timestamp := p_starts_at at time zone 'America/Chicago';
  clock text := to_char(local_start, 'Dy FMHH12:MI AM');
  game text := coalesce(nullif(btrim(p_title), ''), 'A game');
  who text := coalesce(nullif(btrim(p_source_name), ''), case when p_source = 'club' then 'your club' when p_source = 'saved' then 'your filter' else 'A host' end);
begin
  if p_source = 'saved' then
    -- A saved Events filter (#557): "New game for Sand Social sand".
    title := 'New game for ' || left(who, 60);
    body := game || ' · ' || clock
      || coalesce(' · ' || nullif(btrim(p_location), ''), '')
      || ' · ' || greatest(p_going, 0) || case when p_max is not null then ' of ' || p_max else '' end || ' going';
  elsif p_count > 1 then
    title := case when p_source = 'club' then who || ': ' || p_count || ' new games' else who || ' posted ' || p_count || ' games' end;
    body := 'First ' || clock || ' · ' || game;
  else
    title := case when p_source = 'club' then 'New game from ' || who else who || ' posted a game' end;
    body := game || ' · ' || clock
      || coalesce(' · ' || nullif(btrim(p_location), ''), '')
      || ' · ' || greatest(p_going, 0) || case when p_max is not null then ' of ' || p_max else '' end || ' going';
  end if;
  return next;
end;
$function$;


CREATE OR REPLACE FUNCTION public.send_new_game_alerts()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  sent integer;
  today_start timestamptz := date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago';
begin
  with cand as (
    select e.id, e.title, e.location, e.created_by, e.club_id, e.surface, e.skill_levels, e.max_attendees,
           (e.event_date at time zone 'UTC') as starts_at,
           (select count(*)::integer from public.event_attendees a where a.event_id = e.id and a.status = 'attending') as going
    from public.events e
    where e.cancelled_at is null
      and e.created_by is not null
      and e.created_at >= (now() at time zone 'UTC') - interval '70 minutes'
      and e.created_at <= (now() at time zone 'UTC') - interval '10 minutes'
      and e.event_date > (now() at time zone 'UTC')
  ),
  open_cand as (
    select * from cand where max_attendees is null or going < max_attendees
  ),
  sources as (
    select c.id as event_id, m.user_id, 'club'::text as source, c.club_id as group_id, null::text as label
    from open_cand c
    join public.club_members m on m.club_id = c.club_id and m.game_alerts
    union all
    select c.id, r.user_id, 'host'::text, c.created_by, null::text
    from open_cand c
    cross join lateral (
      select a.user_id
      from public.event_attendees a
      join public.events pe on pe.id = a.event_id
      where pe.created_by = c.created_by
        and pe.cancelled_at is null
        and pe.event_date < (now() at time zone 'UTC')
        and pe.event_date > (now() at time zone 'UTC') - interval '180 days'
        and a.status = 'attending'
        and not coalesce(a.no_show, false)
      group by a.user_id
      having count(distinct pe.id) >= 2
    ) r
    union all
    -- A saved Events filter with "Tell me about new games" on (#557). Only filters that name a club
    -- or a host notify, so a filter never sends another city's games. One alert per game.
    select c.id, us.user_id, 'saved'::text, c.id, f ->> 'name'
    from open_cand c
    join public.user_settings us on jsonb_typeof(us.saved_feed_filters) = 'array' and us.saved_feed_filters <> '[]'::jsonb
    cross join lateral jsonb_array_elements(us.saved_feed_filters) f
    where coalesce((f ->> 'notify')::boolean, false)
      and jsonb_typeof(f -> 'filters' -> 'hosts') = 'array'
      and exists (
        select 1 from jsonb_array_elements_text(f -> 'filters' -> 'hosts') h
        where h = 'c:' || c.club_id::text or h = 'h:' || c.created_by::text
      )
      and (coalesce(f -> 'filters' ->> 'surface', 'any') = 'any' or c.surface = f -> 'filters' ->> 'surface')
      and (
        coalesce(f -> 'filters' ->> 'type', 'all') = 'all'
        or exists (
          select 1 from public.event_tags et join public.tags t on t.id = et.tag_id
          where et.event_id = c.id
            and lower(t.name) like case f -> 'filters' ->> 'type' when 'open_play' then '%open play%' else '%tournament%' end
        )
      )
  ),
  eligible as (
    select distinct on (s.event_id, s.user_id) s.event_id, s.user_id, s.source, s.group_id, s.label
    from sources s
    join open_cand c on c.id = s.event_id
    left join public.user_settings us on us.user_id = s.user_id
    cross join lateral (
      select coalesce(us.game_alerts, '{"clubs": true, "hosts": false}'::jsonb) as prefs
    ) p
    where s.user_id <> c.created_by
      and case s.source
            when 'club' then coalesce((p.prefs ->> 'clubs')::boolean, true)
            when 'saved' then true
            else coalesce((p.prefs ->> 'hosts')::boolean, false)
          end
      -- A saved filter is its own rule; the game alert card's filters apply to clubs and hosts.
      and (s.source = 'saved' or public.game_alert_matches(p.prefs, c.surface, c.skill_levels, c.starts_at))
      and not exists (select 1 from public.event_attendees a where a.event_id = s.event_id and a.user_id = s.user_id)
      and not exists (select 1 from public.chat_silences cs where cs.user_id = s.user_id and cs.silenced_user_id = c.created_by)
      and not exists (select 1 from public.game_alert_log g where g.user_id = s.user_id and g.event_id = s.event_id)
      and public.notification_pref_enabled(s.user_id, 'in_app', 'new_game')
    -- A club member hears it as the club's game, not the host's.
    order by s.event_id, s.user_id, (s.source = 'club') desc, (s.source = 'saved') desc
  ),
  groups as (
    select e.user_id, e.source, e.group_id, max(e.label) as label,
           count(*)::integer as n,
           (array_agg(e.event_id order by c.starts_at, e.event_id))[1] as first_event,
           min(c.starts_at) as first_start
    from eligible e
    join open_cand c on c.id = e.event_id
    group by e.user_id, e.source, e.group_id
  ),
  ranked as (
    select g.*,
           row_number() over (partition by g.user_id order by g.first_start, g.group_id) as rn,
           (select count(*)::integer from public.notifications n
             where n.user_id = g.user_id and n.notification_type = 'new_game' and n.created_at >= today_start) as sent_today
    from groups g
  ),
  kept as (
    select * from ranked where rn <= 3 - sent_today
  ),
  logged as (
    insert into public.game_alert_log (user_id, event_id)
    select e.user_id, e.event_id
    from eligible e
    join kept k on k.user_id = e.user_id and k.source = e.source and k.group_id = e.group_id
    on conflict do nothing
    returning user_id, event_id
  ),
  final as (
    -- Only groups whose first game was logged in this run (a concurrent run
    -- that logged it first sends the alert instead).
    select k.*
    from kept k
    where exists (select 1 from logged l where l.user_id = k.user_id and l.event_id = k.first_event)
  )
  insert into public.notifications (user_id, notification_type, title, body, data)
  select f.user_id, 'new_game', t.title, t.body,
         jsonb_build_object(
           'event_id', c.id,
           'source', f.source,
           'count', f.n,
           'deep_link', case
             when f.n = 1 then '/event/' || c.id::text
             when f.source = 'club' then '/club/' || f.group_id::text
             else '/profile/' || f.group_id::text
           end
         )
  from final f
  join open_cand c on c.id = f.first_event
  left join public.clubs cl on f.source = 'club' and cl.id = f.group_id
  left join public.profiles hp on f.source = 'host' and hp.id = f.group_id
  cross join lateral public.new_game_alert_text(
    f.source,
    case
      when f.source = 'club' then cl.name
      when f.source = 'saved' then f.label
      else coalesce(
        nullif(btrim(coalesce(hp.first_name, '') || coalesce(' ' || nullif(left(btrim(hp.last_name), 1), '') || '.', '')), ''),
        hp.username
      )
    end,
    f.n, c.title, c.location, c.starts_at, c.going, c.max_attendees
  ) t;

  get diagnostics sent = row_count;
  return sent;
end;
$function$;


select public.note_migration('20261207030000_saved_feed_filters.sql');
