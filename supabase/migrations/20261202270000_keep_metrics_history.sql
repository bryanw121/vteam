-- Keep usage metrics forever, with hourly summaries (Dec 2 2026).
--
-- Until now the nightly jobs deleted app_events and app_sessions after 180 days and the minute-by-
-- minute online samples after 30, so Explore and Live could never look further back. At vteam's
-- size all of it is tens of MB a year, so nothing is deleted any more, and long ranges read small
-- summary tables instead of raw rows:
--
--   app_events_hourly   one row per hour (UTC), event name and platform: events, people
--   app_online_hourly   one row per hour: peak and average online, samples
--
-- (app_events_daily and app_online_daily stay as they are.) rollup_app_events_hourly() and
-- rollup_app_online_hourly() recompute the last p_hours completed hours, so a missed night is
-- caught up, and the backfill below covers everything stored. The two nightly jobs keep their
-- names (job health and scripts/job-health.mjs know them) and now only roll up.
--
-- Privacy (constants/legal.ts, "Usage data"): detail is tied to an account or device for 180 days
-- only. anonymize_old_usage() clears user_id, anon_id and session_id from older events, and the
-- account and device from older sessions, nightly, so the rows that stay identify nobody.
--
-- Guard: health_problems() reports 'storage: usage metrics' past 1 GB (metrics_storage_mb()), so
-- the alert push says when to start archiving raw months to Storage.
--
-- Owner-only like the other metrics tables: RLS on, no policies, no client grants. Additive.

create table if not exists public.app_events_hourly (
  hour timestamptz not null,
  name text not null,
  platform text not null default 'unknown',
  events integer not null check (events >= 0),
  people integer not null check (people >= 0),
  updated_at timestamptz not null default now(),
  primary key (hour, name, platform)
);
alter table public.app_events_hourly enable row level security;
revoke all on public.app_events_hourly from anon, authenticated;

create table if not exists public.app_online_hourly (
  hour timestamptz primary key,
  peak integer not null check (peak >= 0),
  avg_online numeric(8, 2) not null default 0,
  samples integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.app_online_hourly enable row level security;
revoke all on public.app_online_hourly from anon, authenticated;

create index if not exists app_events_created_at_idx on public.app_events (created_at);

create or replace function public.rollup_app_events_hourly(p_hours integer default 48)
returns integer
language sql
security invoker
set search_path = ''
as $function$
  with bounds as (select date_trunc('hour', now()) as upto),
  totals as (
    select date_trunc('hour', e.created_at) as hour,
           e.name,
           coalesce(e.platform, 'unknown') as platform,
           count(*)::integer as events,
           count(distinct coalesce(e.user_id::text, e.anon_id))::integer as people
    from public.app_events e, bounds
    where e.created_at >= bounds.upto - make_interval(hours => greatest(p_hours, 1))
      and e.created_at < bounds.upto
    group by 1, 2, 3
  ),
  upserted as (
    insert into public.app_events_hourly as t (hour, name, platform, events, people, updated_at)
    select hour, name, platform, events, people, now() from totals
    on conflict (hour, name, platform) do update
      set events = excluded.events, people = excluded.people, updated_at = excluded.updated_at
    returning 1
  )
  select count(*)::integer from upserted
$function$;
revoke execute on function public.rollup_app_events_hourly(integer) from public, anon, authenticated;

create or replace function public.rollup_app_online_hourly(p_hours integer default 48)
returns integer
language sql
security definer
set search_path = ''
as $function$
  with bounds as (select date_trunc('hour', now()) as upto),
  agg as (
    select date_trunc('hour', s.at) as hour,
           max(s.online) as peak,
           round(avg(s.online)::numeric, 2) as avg_online,
           count(*)::integer as samples
    from public.app_online_samples s, bounds
    where s.at >= bounds.upto - make_interval(hours => greatest(p_hours, 1))
      and s.at < bounds.upto
    group by 1
  ),
  upserted as (
    insert into public.app_online_hourly as t (hour, peak, avg_online, samples, updated_at)
    select hour, peak, avg_online, samples, now() from agg
    on conflict (hour) do update
      set peak = excluded.peak, avg_online = excluded.avg_online, samples = excluded.samples,
          updated_at = excluded.updated_at
    returning 1
  )
  select count(*)::integer from upserted
$function$;
revoke all on function public.rollup_app_online_hourly(integer) from public, anon, authenticated;

/** Older than p_days: events and sessions no longer say whose they were. Returns rows changed. */
create or replace function public.anonymize_old_usage(p_days integer default 180)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_cutoff timestamptz := now() - make_interval(days => greatest(p_days, 1));
  n1 integer; n2 integer;
begin
  update public.app_events set user_id = null, anon_id = null, session_id = null
   where created_at < v_cutoff and (user_id is not null or anon_id is not null or session_id is not null);
  get diagnostics n1 = row_count;
  update public.app_sessions set user_id = null, anon_id = 'anonymous'
   where last_seen < v_cutoff and (user_id is not null or anon_id <> 'anonymous');
  get diagnostics n2 = row_count;
  return n1 + n2;
end;
$function$;
revoke all on function public.anonymize_old_usage(integer) from public, anon, authenticated;

/** How much the usage metrics take on disk, in MB (raw rows and summaries). */
create or replace function public.metrics_storage_mb()
returns integer
language sql
stable
security definer
set search_path = ''
as $function$
  select (coalesce(sum(pg_catalog.pg_total_relation_size(c.oid)), 0) / 1048576)::integer
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in ('app_events', 'app_events_daily', 'app_events_hourly', 'app_sessions',
                      'app_online_samples', 'app_online_daily', 'app_online_hourly')
$function$;
revoke all on function public.metrics_storage_mb() from public, anon, authenticated;

/** Everything failing right now, one row per check. p_probe_site: false in tests (no network). */
create or replace function public.health_problems(p_probe_site boolean default true)
returns table (check_name text, detail text)
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare r record; v_status integer; v_url text;
begin
  -- The site answers.
  if p_probe_site then
    select site_url into v_url from public.alert_config;
    if v_url is not null then
      begin
        perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '10000');
        select status into v_status from extensions.http_get(v_url);
      exception when others then v_status := null;
      end;
      if v_status is distinct from 200 then
        check_name := 'site: vteamvolleyball.com'; detail := 'answered ' || coalesce(v_status::text, 'nothing (timeout or error)');
        return next;
      end if;
    end if;
  end if;

  -- Cron jobs: present, active, recently successful, not failing on and off.
  if to_regclass('cron.job') is not null then
    for r in
      select x.jobname, x.max_age_minutes, j.jobid, j.active,
             (select max(d.end_time) from cron.job_run_details d where d.jobid = j.jobid and d.status = 'succeeded') as last_ok,
             (select count(*) from cron.job_run_details d where d.jobid = j.jobid and d.status = 'failed' and d.start_time > now() - interval '24 hours') as failed
        from public.alert_job_expectations x left join cron.job j on j.jobname = x.jobname
    loop
      if r.jobid is null then
        if r.jobname <> 'kudos-reminders' or exists (select 1 from public.alert_config) then
          check_name := 'job: ' || r.jobname; detail := 'missing'; return next;
        end if;
      elsif not r.active then
        check_name := 'job: ' || r.jobname; detail := 'turned off'; return next;
      elsif r.last_ok is null or r.last_ok < now() - make_interval(mins => r.max_age_minutes) then
        check_name := 'job: ' || r.jobname;
        detail := 'no successful run since ' || coalesce(to_char(r.last_ok at time zone 'America/Chicago', 'Mon DD HH12:MI AM'), 'ever')
                  || ' (limit ' || r.max_age_minutes || ' min)';
        return next;
      elsif r.failed >= 3 then
        check_name := 'job: ' || r.jobname; detail := r.failed || ' failed runs in 24 h'; return next;
      end if;
    end loop;
  end if;

  -- Outside schedules (Skelly imports), same limits as scripts/feed-freshness.mjs.
  if coalesce((select max(updated_at) from public.external_sessions where region = 'austin'), '-infinity') < now() - interval '3 hours' then
    check_name := 'feed: outside sessions'; detail := 'no import in 3 h'; return next;
  end if;
  if coalesce((select max(updated_at) from public.external_programs), '-infinity') < now() - interval '6 hours' then
    check_name := 'feed: leagues and tournaments'; detail := 'no import in 6 h'; return next;
  end if;

  -- Players waiting to pay, and Squarespace hasn't been checked for them.
  for r in
    select s.name, count(*) as waiting
      from public.event_payment_holds h
      join public.event_payment_links l on l.event_id = h.event_id
      join public.payment_stores s on s.id = l.store_id
     where h.paid_at is null and h.released_at is null and h.held_at < now() - interval '10 minutes'
       and coalesce(s.last_synced_at, '-infinity') < now() - interval '10 minutes'
     group by s.name
  loop
    check_name := 'payments: ' || r.name; detail := r.waiting || ' players waiting, no Squarespace check in 10 min'; return next;
  end loop;

  -- Usage metrics are kept forever (Dec 2 2026): say when they outgrow their budget, so old raw
  -- months can move to Storage before the database fills (their summaries stay).
  if public.metrics_storage_mb() > 1024 then
    check_name := 'storage: usage metrics';
    detail := public.metrics_storage_mb() || ' MB, over the 1 GB budget: archive raw months older than a year';
    return next;
  end if;

  -- The rest of job_health(): points, crashes, webhook calls.
  for r in select * from public.job_health() h where h.check_name in ('points: unpaid attendees', 'app: crashes', 'pg_net: responses') loop
    if (r.check_name = 'pg_net: responses' and r.failures_24h >= 3) or (r.check_name <> 'pg_net: responses' and r.ok = false) then
      check_name := r.check_name; detail := r.detail; return next;
    end if;
  end loop;
end;
$$;
revoke all on function public.health_problems(boolean) from public, anon, authenticated;

-- Backfill every hour still stored.
select public.rollup_app_events_hourly(24 * 400);
select public.rollup_app_online_hourly(24 * 400);

-- The nightly jobs roll up, take the names off what is older than 180 days, and delete nothing.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'prune-app-events') then
    perform cron.unschedule('prune-app-events');
  end if;
  perform cron.schedule('prune-app-events', '17 3 * * *',
    $job$select public.rollup_app_events(); select public.rollup_app_events_hourly(); select public.anonymize_old_usage()$job$);
  if exists (select 1 from cron.job where jobname = 'prune-app-online') then
    perform cron.unschedule('prune-app-online');
  end if;
  perform cron.schedule('prune-app-online', '23 9 * * *',
    $job$select public.rollup_app_online(); select public.rollup_app_online_hourly()$job$);
end $$;

select public.note_migration('20261202270000_keep_metrics_history.sql');
