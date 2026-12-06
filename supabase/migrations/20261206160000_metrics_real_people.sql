-- Metrics count real people (Dec 6 2026). Monthly active read 108 with 33 accounts and about 25
-- real people: every page load sends a heartbeat at once, so each link preview, crawler render
-- and tap-and-close counted as a person (76 of the 101 guest devices in 30 days stayed under 10 s),
-- and a phone that browsed as a guest before signing in counted twice.
--
-- One definition for every admin count, in three helpers:
--   metrics_person(user, device): the account, else the account last signed in on that device,
--     else the device. A guest who later signs up is one person.
--   metrics_engaged_session(...): signed in, or open a minute or more (a 2nd heartbeat), or did
--     something (any event outside metrics_passive_events(), which the app sends by itself;
--     PASSIVE_EVENTS in constants/analytics.ts must match it).
--   metrics_sessions(from, to): sessions seen in the window, minus crawlers and test accounts,
--     with both of the above.
-- Overview's daily, weekly and monthly active, platforms, sessions and online now; Live's
-- visitors; and the events funnel use them. Quick visits stay visible as their own number.

create index if not exists app_sessions_anon_signed_in_idx
  on public.app_sessions (anon_id, last_seen desc) where user_id is not null;

create or replace function public.metrics_person(p_user uuid, p_anon text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    p_user::text,
    (select s.user_id::text from public.app_sessions s
      where p_anon is not null and s.anon_id = p_anon and s.user_id is not null
      order by s.last_seen desc limit 1),
    p_anon
  )
$$;

create or replace function public.metrics_bot_session(p_session text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_session is not null and exists (
    select 1 from public.app_events b
    where b.session_id = p_session and b.name = 'session_start' and b.props->>'bot' = 'true'
  )
$$;

-- Events the app sends by itself on open or in the background, so they say nothing about
-- whether a person used it. Keep equal to PASSIVE_EVENTS in constants/analytics.ts.
create or replace function public.metrics_passive_events()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'app_crash', 'app_updated_in_tab', 'appearance_followed', 'banner_shown', 'event_first_paint',
    'feed_first_paint', 'pay_hold_paid', 'pay_hold_released', 'pay_reminder_shown',
    'player_setup_shown', 'recap_shown', 'screen_load_failed', 'screen_view', 'server_unreachable',
    'session_start', 'startup_timing', 'tour_started', 'tour_step_missing', 'tour_step_viewed',
    'web_push_state'
  ]::text[]
$$;

create or replace function public.metrics_engaged_session(p_session text, p_user uuid, p_heartbeats integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user is not null
    or coalesce(p_heartbeats, 0) >= 2
    or exists (
      select 1 from public.app_events e
      where e.session_id = p_session and e.name <> all (public.metrics_passive_events())
    )
$$;

create or replace function public.metrics_sessions(p_from timestamptz, p_to timestamptz)
returns table (
  id text, user_id uuid, anon_id text, person text, platform text, app_version text, screen text,
  started_at timestamptz, last_seen timestamptz, heartbeats integer, engaged boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.user_id, s.anon_id, public.metrics_person(s.user_id, s.anon_id), s.platform,
         s.app_version, s.screen, s.started_at, s.last_seen, s.heartbeats,
         public.metrics_engaged_session(s.id, s.user_id, s.heartbeats)
  from public.app_sessions s
  where s.last_seen >= p_from and s.started_at < p_to
    and not public.metrics_bot_session(s.id)
    and not exists (select 1 from public.metrics_excluded_users x where x.user_id = s.user_id)
$$;

revoke all on function public.metrics_person(uuid, text) from public, anon, authenticated;
revoke all on function public.metrics_bot_session(text) from public, anon, authenticated;
revoke all on function public.metrics_passive_events() from public, anon, authenticated;
revoke all on function public.metrics_engaged_session(text, uuid, integer) from public, anon, authenticated;
revoke all on function public.metrics_sessions(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.admin_metrics_overview(p_from date default null, p_to date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  tz constant text := 'America/Chicago';
  v_today date := (now() at time zone tz)::date;
  v_from date;
  v_to date;
  v_days integer;
  v_lo date;
  v_start timestamptz;
  v_end timestamptz;
  v_result jsonb;
begin
  if not public.current_user_is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  v_to := least(coalesce(p_to, v_today), v_today);
  v_from := greatest(coalesce(p_from, v_to - 29), v_to - 365);
  if v_from > v_to then v_from := v_to; end if;
  v_days := v_to - v_from + 1;
  -- Activity is read back far enough for the prior period and a 30-day MAU.
  v_lo := least(v_from - v_days, v_to - 29);
  v_start := v_from::timestamp at time zone tz;
  v_end := (v_to + 1)::timestamp at time zone tz;

  with
  visits as (
    select * from public.metrics_sessions((v_lo::timestamp at time zone tz), v_end)
  ),
  sess as (
    select v.id, v.person as who, v.user_id, v.anon_id, v.platform, v.app_version, v.started_at, v.last_seen
    from visits v where v.engaged
  ),
  quick as (
    select v.* from visits v
    where not v.engaged and not exists (select 1 from sess where sess.who = v.person)
  ),
  act as (
    select distinct sess.who, sess.platform, d.day
    from sess
    cross join lateral (values ((sess.started_at at time zone tz)::date), ((sess.last_seen at time zone tz)::date)) d(day)
  ),
  days as (
    select g::date as day from generate_series(v_lo::timestamp, v_to::timestamp, interval '1 day') g
  ),
  daily as (
    select d.day, count(distinct a.who)::integer as active
    from days d left join act a on a.day = d.day
    group by d.day
  ),
  peaks as (
    select o.day, o.peak, o.peak_at from public.app_online_daily o where o.day between v_from and v_to
    union all
    select v_today, max(s.online), (array_agg(s.at order by s.online desc, s.at))[1]
    from public.app_online_samples s
    where s.at >= (v_today::timestamp at time zone tz)
    having count(*) > 0 and v_today between v_from and v_to
  ),
  cur_sessions as (
    select * from sess where sess.started_at >= v_start and sess.started_at < v_end
  ),
  live as (
    select distinct on (v.person) v.person as who, v.user_id
    from public.metrics_sessions(now() - interval '90 seconds', now() + interval '1 minute') v
    order by v.person, v.last_seen desc
  ),
  native_latest as (
    select distinct on (who) who, platform, app_version
    from sess
    where platform in ('ios', 'android') and last_seen > now() - interval '30 days'
    order by who, last_seen desc
  ),
  newest as (
    select max(public.app_version_key(app_version)) as k from native_latest
  ),
  screen_events as (
    select public.metrics_person(e.user_id, e.anon_id) as who, e.user_id, e.props->>'screen' as screen
    from public.app_events e
    where e.name = 'screen_view' and e.created_at >= v_start and e.created_at < v_end
      and not public.metrics_bot_session(e.session_id)
      and not exists (select 1 from public.metrics_excluded_users x where x.user_id = e.user_id)
  ),
  funnel_feed as (select distinct who, user_id from screen_events where screen = '/'),
  funnel_event as (
    select distinct f.who, f.user_id from funnel_feed f
    where exists (select 1 from screen_events x where x.who = f.who and x.screen = '/event/[id]')
  ),
  funnel_rsvp as (
    select f.who from funnel_event f
    where f.user_id is not null
      and exists (select 1 from public.event_attendees ea
                  where ea.user_id = f.user_id and ea.joined_at >= v_start and ea.joined_at < v_end)
  ),
  signups as (
    select p.id, p.created_at from public.profiles p where p.created_at >= v_start and p.created_at < v_end
  )
  select jsonb_build_object(
    'from', v_from,
    'to', v_to,
    'online', jsonb_build_object(
      'now', (select count(*) from live),
      'signed_in', (select count(*) from live where user_id is not null),
      'guests', (select count(*) from live where user_id is null)
    ),
    'dau_avg', (select round(avg(active)::numeric, 1) from daily where day between v_from and v_to),
    'dau_avg_prev', (select round(avg(active)::numeric, 1) from daily where day between v_from - v_days and v_from - 1),
    'wau', (select count(distinct who) from act where day between v_to - 6 and v_to),
    'wau_prev', (select count(distinct who) from act where day between v_to - 13 and v_to - 7),
    'mau', (select count(distinct who) from act where day between v_to - 29 and v_to),
    -- Visitors who only ever opened vteam for under a minute and did nothing (link previews,
    -- crawlers, a tap and close): shown beside the counts, never in them.
    'quick_visitors', (select count(distinct q.person) from quick q where q.last_seen >= ((v_to - 29)::timestamp at time zone tz)),
    'accounts', (select count(*) from public.profiles),
    'signups', (select count(*) from signups),
    'signups_from_guests', (
      select count(*) from signups su
      where exists (
        select 1 from public.app_sessions g
        where g.started_at < su.created_at
          and g.anon_id in (select u.anon_id from public.app_sessions u where u.user_id = su.id)
      )
    ),
    'sessions', (select count(*) from cur_sessions),
    'median_session_s', (
      select round(percentile_cont(0.5) within group (order by extract(epoch from last_seen - started_at))::numeric)
      from cur_sessions
    ),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'active', d.active, 'peak', p.peak, 'peak_at', p.peak_at) order by d.day)
      from daily d left join peaks p on p.day = d.day
      where d.day between v_from and v_to
    ), '[]'::jsonb),
    'platforms', coalesce((
      select jsonb_object_agg(platform, n)
      from (select platform, count(distinct who)::integer as n from act where day between v_from and v_to group by platform) x
    ), '{}'::jsonb),
    'versions', jsonb_build_object(
      'newest', (select array_to_string(k, '.') from newest),
      'behind', (
        select count(*) from native_latest nl, newest
        where newest.k is not null and public.app_version_key(nl.app_version) < newest.k
      )
    ),
    'top_screens', coalesce((
      select jsonb_agg(jsonb_build_object('screen', screen, 'views', views, 'people', people) order by views desc, screen)
      from (
        select screen, count(*)::integer as views, count(distinct who)::integer as people
        from screen_events where screen is not null group by screen order by views desc, screen limit 8
      ) x
    ), '[]'::jsonb),
    'actions', jsonb_build_object(
      'rsvps', (select count(*) from public.event_attendees ea where ea.joined_at >= v_start and ea.joined_at < v_end and not exists (select 1 from public.metrics_excluded_users x where x.user_id = ea.user_id)),
      'hosted', (select count(*) from public.events ev where ev.created_at >= v_start and ev.created_at < v_end and ev.created_by is not null and not exists (select 1 from public.metrics_excluded_users x where x.user_id = ev.created_by)),
      'messages', (select count(*) from public.messages m where m.created_at >= v_start and m.created_at < v_end and not exists (select 1 from public.metrics_excluded_users x where x.user_id = m.sender_id)),
      'kudos', (select count(*) from public.cheers c where c.created_at >= v_start and c.created_at < v_end and (c.giver_id is null or not exists (select 1 from public.metrics_excluded_users x where x.user_id = c.giver_id))),
      'friend_requests', (select count(*) from public.friend_requests fr where fr.created_at >= v_start and fr.created_at < v_end and not exists (select 1 from public.metrics_excluded_users x where x.user_id = fr.requester_id)),
      'clubs_joined', (select count(*) from public.club_members cm where cm.joined_at >= v_start and cm.joined_at < v_end and not exists (select 1 from public.metrics_excluded_users x where x.user_id = cm.user_id)),
      'outside_links', (select count(*) from public.app_events e where e.name = 'outside_link_opened' and e.created_at >= v_start and e.created_at < v_end and (e.session_id is null or not exists (select 1 from public.app_events b where b.session_id = e.session_id and b.name = 'session_start' and b.props->>'bot' = 'true')))
    ),
    'funnel', jsonb_build_object(
      'feed', (select count(*) from funnel_feed),
      'event', (select count(*) from funnel_event),
      'rsvp', (select count(*) from funnel_rsvp)
    )
  ) into v_result;
  return v_result;
end;
$function$;

create or replace function public.admin_metrics_events(p_from date default null, p_to date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  tz constant text := 'America/Chicago';
  v_today date := (now() at time zone tz)::date;
  v_from date;
  v_to date;
  v_start timestamptz;
  v_end timestamptz;
  v_result jsonb;
begin
  if not public.current_user_is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  v_to := least(coalesce(p_to, v_today), v_today);
  v_from := greatest(coalesce(p_from, v_to - 29), v_to - 365);
  if v_from > v_to then v_from := v_to; end if;
  v_start := v_from::timestamp at time zone tz;
  v_end := (v_to + 1)::timestamp at time zone tz;

  with
  ev as (
    select e.name, e.props, public.metrics_person(e.user_id, e.anon_id) as who
    from public.app_events e
    where e.created_at >= v_start and e.created_at < v_end
      and not public.metrics_bot_session(e.session_id)
      and not exists (select 1 from public.metrics_excluded_users x where x.user_id = e.user_id)
      and e.name in ('outside_link_opened', 'share_tapped', 'feed_filter_changed', 'scorekeeper_match')
  ),
  outside as (select props->>'kind' as kind, props->>'org' as org, who from ev where name = 'outside_link_opened'),
  shares as (select props->>'method' as method, who from ev where name = 'share_tapped'),
  filters as (select props->>'filter' as filter, props->>'surface' as surface, who from ev where name = 'feed_filter_changed'),
  matches as (select props->>'stage' as stage, who from ev where name = 'scorekeeper_match'),
  guests as (
    select g.anon_id, min(g.started_at) as first_at
    from public.app_sessions g
    where g.user_id is null and g.started_at >= v_start and g.started_at < v_end
      and not public.metrics_bot_session(g.id)
      and public.metrics_engaged_session(g.id, g.user_id, g.heartbeats)
    group by g.anon_id
  ),
  converted as (
    select gd.anon_id, u.user_id, min(u.started_at) as signed_in_at
    from guests gd
    join public.app_sessions u on u.anon_id = gd.anon_id and u.user_id is not null and u.last_seen >= gd.first_at
    group by gd.anon_id, u.user_id
  )
  select jsonb_build_object(
    'from', v_from,
    'to', v_to,
    'outside_links', jsonb_build_object(
      'taps', (select count(*) from outside),
      'people', (select count(distinct who) from outside),
      'by_kind', coalesce((
        select jsonb_object_agg(kind, n) from (select coalesce(kind, 'unknown') as kind, count(*)::integer as n from outside group by 1) x
      ), '{}'::jsonb),
      'top_orgs', coalesce((
        select jsonb_agg(jsonb_build_object('org', org, 'taps', taps, 'people', people) order by taps desc, org)
        from (
          select coalesce(org, 'unknown') as org, count(*)::integer as taps, count(distinct who)::integer as people
          from outside group by 1 order by taps desc, org limit 8
        ) x
      ), '[]'::jsonb)
    ),
    'shares', jsonb_build_object(
      'taps', (select count(*) from shares),
      'people', (select count(distinct who) from shares),
      'by_method', coalesce((
        select jsonb_object_agg(method, n) from (select coalesce(method, 'unknown') as method, count(*)::integer as n from shares group by 1) x
      ), '{}'::jsonb)
    ),
    'filters', coalesce((
      select jsonb_agg(jsonb_build_object('filter', filter, 'surface', surface, 'times', times, 'people', people) order by times desc, filter, surface)
      from (
        select coalesce(filter, 'all') as filter, coalesce(surface, 'all') as surface,
               count(*)::integer as times, count(distinct who)::integer as people
        from filters group by 1, 2 order by times desc limit 8
      ) x
    ), '[]'::jsonb),
    'scorekeeper', jsonb_build_object(
      'started', (select count(*) from matches where stage = 'started'),
      'finished', (select count(*) from matches where stage = 'finished'),
      'people', (select count(distinct who) from matches)
    ),
    'guest_funnel', jsonb_build_object(
      'guests', (select count(*) from guests),
      'signed_in', (select count(distinct anon_id) from converted),
      'rsvped', (
        select count(distinct c.anon_id) from converted c
        where exists (
          select 1 from public.event_attendees ea
          where ea.user_id = c.user_id and ea.joined_at >= c.signed_in_at
        )
      )
    )
  ) into v_result;
  return v_result;
end;
$function$;
revoke all on function public.admin_metrics_events(date, date) from public, anon;
grant execute on function public.admin_metrics_events(date, date) to authenticated;

create or replace function public.admin_online_now()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  tz constant text := 'America/Chicago';
  v_result jsonb;
begin
  if not public.current_user_is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  with
  latest as (
    select distinct on (s.person) s.person as who, s.user_id, s.platform, s.app_version, s.screen, s.started_at
    from public.metrics_sessions(now() - interval '90 seconds', now() + interval '1 minute') s
    order by s.person, s.last_seen desc
  )
  select jsonb_build_object(
    'at', now(),
    'online', (select count(*) from latest),
    'signed_in', (select count(*) from latest where user_id is not null),
    'guests', (select count(*) from latest where user_id is null),
    'by_platform', coalesce((
      select jsonb_object_agg(platform, n) from (select platform, count(*)::integer as n from latest group by platform) x
    ), '{}'::jsonb),
    'by_screen', coalesce((
      select jsonb_agg(jsonb_build_object('screen', screen, 'people', n) order by n desc, screen)
      from (select screen, count(*)::integer as n from latest where screen is not null group by screen) x
    ), '[]'::jsonb),
    'last_hour', coalesce((
      select jsonb_agg(jsonb_build_object('at', s.at, 'online', s.online) order by s.at)
      from public.app_online_samples s where s.at > now() - interval '60 minutes'
    ), '[]'::jsonb),
    'today_peak', (
      select jsonb_build_object('peak', s.online, 'at', s.at)
      from public.app_online_samples s
      where s.at >= ((now() at time zone tz)::date::timestamp at time zone tz)
      order by s.online desc, s.at limit 1
    ),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', l.user_id, 'username', p.username, 'first_name', p.first_name, 'last_name', p.last_name,
        'avatar_url', p.avatar_url, 'screen', l.screen, 'platform', l.platform, 'app_version', l.app_version,
        'started_at', l.started_at
      ) order by l.started_at)
      from latest l join public.profiles p on p.id = l.user_id
    ), '[]'::jsonb),
    'guest_screens', coalesce((
      select jsonb_agg(distinct l.screen) from latest l where l.user_id is null and l.screen is not null
    ), '[]'::jsonb),
    'guest_platforms', coalesce((
      select jsonb_agg(distinct l.platform) from latest l where l.user_id is null
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$function$;
revoke all on function public.admin_online_now() from public, anon;
grant execute on function public.admin_online_now() to authenticated;

create or replace function public.admin_traffic_series(p_minutes integer default 60)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_minutes integer := least(greatest(coalesce(p_minutes, 60), 60), 43200);
  -- Bucket size by span: 1 h → 1 min, 3 h → 2 min, 12 h → 10 min, 1 d → 20 min, 3 d → 1 h, 1 wk → 2 h, 30 d → 8 h.
  v_bucket integer := case
    when v_minutes <= 60 then 60
    when v_minutes <= 180 then 120
    when v_minutes <= 720 then 600
    when v_minutes <= 1440 then 1200
    when v_minutes <= 4320 then 3600
    when v_minutes <= 10080 then 7200
    else 28800 end;
  v_to timestamptz := to_timestamp(floor(extract(epoch from now()) / v_bucket) * v_bucket + v_bucket);
  v_from timestamptz := v_to - make_interval(mins => v_minutes);
  v_result jsonb;
begin
  if not public.current_user_is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  with
  buckets as (
    select g as at from generate_series(v_from, v_to - make_interval(secs => v_bucket), make_interval(secs => v_bucket)) g
  ),
  online as (
    select to_timestamp(floor(extract(epoch from s.at) / v_bucket) * v_bucket) as at,
           max(s.online)::integer as peak, round(avg(s.online), 1) as average
    from public.app_online_samples s
    where s.at >= v_from and s.at < v_to
    group by 1
  ),
  sessions as (
    select s.started_at, s.user_id, s.person as who, s.engaged
    from public.metrics_sessions(v_from, v_to) s
    where s.started_at >= v_from
  ),
  visits as (
    select to_timestamp(floor(extract(epoch from started_at) / v_bucket) * v_bucket) as at,
           count(*)::integer as visits, count(*) filter (where user_id is null)::integer as guest_visits
    from sessions group by 1
  )
  select jsonb_build_object(
    'from', v_from, 'to', v_to, 'minutes', v_minutes, 'bucket_seconds', v_bucket,
    'points', coalesce((
      select jsonb_agg(jsonb_build_object(
        'at', b.at, 'online', o.peak, 'online_avg', o.average,
        'visits', coalesce(v.visits, 0), 'guest_visits', coalesce(v.guest_visits, 0)
      ) order by b.at)
      from buckets b left join online o on o.at = b.at left join visits v on v.at = b.at
    ), '[]'::jsonb),
    'totals', jsonb_build_object(
      'visits', (select count(*) from sessions),
      'guest_visits', (select count(*) from sessions where user_id is null),
      'visitors', (select count(distinct who) from sessions where engaged),
      -- People who never signed in during the span (a device later signed in counts once, as signed in).
      'guest_visitors', (select count(distinct who) from sessions g where g.engaged and not exists (select 1 from sessions a where a.who = g.who and a.user_id is not null)),
      'signed_in_visitors', (select count(distinct who) from sessions where user_id is not null),
      'quick_visitors', (select count(distinct s.who) from sessions s where not exists (select 1 from sessions e where e.engaged and e.who = s.who)),
      'screen_views', (
        select count(*) from public.app_events e
        where e.name = 'screen_view' and e.created_at >= v_from and e.created_at < v_to
          and not exists (select 1 from public.metrics_excluded_users x where x.user_id = e.user_id)
      ),
      'peak', (
        select jsonb_build_object('online', s.online, 'at', s.at)
        from public.app_online_samples s where s.at >= v_from and s.at < v_to
        order by s.online desc, s.at desc limit 1
      )
    )
  ) into v_result;
  return v_result;
end;
$function$;
revoke all on function public.admin_traffic_series(integer) from public, anon;
grant execute on function public.admin_traffic_series(integer) to authenticated;

select public.note_migration('20261206160000_metrics_real_people.sql');
