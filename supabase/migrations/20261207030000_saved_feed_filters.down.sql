-- Undo 20261207030000_saved_feed_filters.sql.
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
  who text := coalesce(nullif(btrim(p_source_name), ''), case when p_source = 'club' then 'your club' else 'A host' end);
begin
  if p_count > 1 then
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
    select c.id as event_id, m.user_id, 'club'::text as source, c.club_id as group_id
    from open_cand c
    join public.club_members m on m.club_id = c.club_id and m.game_alerts
    union all
    select c.id, r.user_id, 'host'::text, c.created_by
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
  ),
  eligible as (
    select distinct on (s.event_id, s.user_id) s.event_id, s.user_id, s.source, s.group_id
    from sources s
    join open_cand c on c.id = s.event_id
    left join public.user_settings us on us.user_id = s.user_id
    cross join lateral (
      select coalesce(us.game_alerts, '{"clubs": true, "hosts": false}'::jsonb) as prefs
    ) p
    where s.user_id <> c.created_by
      and case s.source
            when 'club' then coalesce((p.prefs ->> 'clubs')::boolean, true)
            else coalesce((p.prefs ->> 'hosts')::boolean, false)
          end
      and public.game_alert_matches(p.prefs, c.surface, c.skill_levels, c.starts_at)
      and not exists (select 1 from public.event_attendees a where a.event_id = s.event_id and a.user_id = s.user_id)
      and not exists (select 1 from public.chat_silences cs where cs.user_id = s.user_id and cs.silenced_user_id = c.created_by)
      and not exists (select 1 from public.game_alert_log g where g.user_id = s.user_id and g.event_id = s.event_id)
      and public.notification_pref_enabled(s.user_id, 'in_app', 'new_game')
    -- A club member hears it as the club's game, not the host's.
    order by s.event_id, s.user_id, (s.source = 'club') desc
  ),
  groups as (
    select e.user_id, e.source, e.group_id,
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


alter table public.user_settings drop constraint if exists user_settings_saved_feed_filters_check;
-- contract: the column was added by this migration and nothing outside it reads it once undone.
alter table public.user_settings drop column if exists saved_feed_filters;

select public.unnote_migration('20261207030000_saved_feed_filters.sql');
