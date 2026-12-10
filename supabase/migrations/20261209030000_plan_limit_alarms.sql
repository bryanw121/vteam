-- Alarms before vteam reaches its Supabase plan's limits (Dec 9 2026, Bryan: "We should have
-- alarms for hitting limits"). The plan is Pro; what it includes is in plan_limits(), so a plan
-- change is one edit there. plan_usage() measures what the database can see (database size, files
-- in Storage, peak people online, monthly active accounts) and plan_limit_problems() reports any at
-- 75% or more of its limit. health_problems() includes it, so the phone and email alerts fire with
-- weeks of warning, not after a limit is hit. Egress and edge function calls aren't visible from
-- the database (Supabase's usage page shows them).

create or replace function public.plan_limits()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  -- Supabase Pro, included amounts (Dec 2026). Past these, Pro bills extra or (with the spend cap
  -- on) throttles; either way it should never come as a surprise.
  select jsonb_build_object(
    'database_mb', 8192,          -- disk
    'storage_mb', 102400,         -- Storage files (photos)
    'realtime_peak', 500,         -- concurrent Realtime connections; each open app holds one
    'monthly_active_users', 100000
  )
$$;

create or replace function public.plan_usage()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'database_mb', (pg_catalog.pg_database_size(pg_catalog.current_database()) / 1048576)::integer,
    'storage_mb', (select (coalesce(sum((o.metadata->>'size')::bigint), 0) / 1048576)::integer from storage.objects o),
    'realtime_peak', (select coalesce(max(s.online), 0) from public.app_online_samples s where s.at > now() - interval '7 days'),
    -- Supabase counts an account active when it signs in or refreshes its session, which an open app
    -- does; app_sessions sees the same accounts (auth.users.last_sign_in_at misses refreshes).
    'monthly_active_users', (select count(distinct a.user_id) from public.app_sessions a where a.user_id is not null and a.last_seen > now() - interval '30 days')
  )
$$;
revoke all on function public.plan_usage() from public, anon, authenticated;

create or replace function public.plan_limit_problems(p_usage jsonb default null)
returns table (check_name text, detail text)
language sql
stable
security definer
set search_path = ''
as $$
  with u as (select coalesce(p_usage, public.plan_usage()) as usage, public.plan_limits() as lim),
  rows as (
    select k.key, (u.usage->>k.key)::numeric as used, (u.lim->>k.key)::numeric as cap,
           case k.key when 'database_mb' then 'database size'
                      when 'storage_mb' then 'file storage (photos)'
                      when 'realtime_peak' then 'people online at once (Realtime)'
                      else 'monthly active accounts' end as label,
           case when k.key like '%_mb' then ' MB' else '' end as unit
      from u, jsonb_object_keys(u.lim) as k(key)
  )
  select 'plan limit: ' || r.label,
         r.used || r.unit || ' of ' || r.cap || r.unit || ' (' || round(100 * r.used / r.cap) || '%)'
           || ': raise the plan or trim before it runs out'
    from rows r
   where r.used is not null and r.cap > 0 and r.used >= 0.75 * r.cap
$$;
revoke all on function public.plan_limit_problems(jsonb) from public, anon, authenticated;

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

  -- Exports to Google (BigQuery nightly, database backup weekly): only once one has run, so
  -- nothing is reported before the export is set up (Dec 2 2026).
  -- (The CASEs live in the query: in a PL/pgSQL IF, the first THEN ends the condition.)
  for r in
    select e.last_ok_at,
           case e.kind when 'nightly' then interval '48 hours' else interval '9 days' end as max_age,
           case e.kind when 'nightly' then 'BigQuery nightly' else 'weekly backup' end as label
      from public.export_runs e
  loop
    if r.last_ok_at < now() - r.max_age then
      check_name := 'export: ' || r.label;
      detail := 'no successful run since ' || to_char(r.last_ok_at at time zone 'America/Chicago', 'Mon DD HH12:MI AM');
      return next;
    end if;
  end loop;

  -- Who is in each game (Dec 9 2026): over a limit, in a paid game without paying, or in by an
  -- unknown way. roster_problems() says which.
  for r in select * from public.roster_problems() loop
    check_name := r.check_name; detail := r.detail; return next;
  end loop;

  -- The Supabase plan's limits (Dec 9 2026): anything at 75% or more.
  for r in select * from public.plan_limit_problems() loop
    check_name := r.check_name; detail := r.detail; return next;
  end loop;

  -- The rest of job_health(): points, crashes, webhook calls.
  for r in select * from public.job_health() h where h.check_name in ('points: unpaid attendees', 'app: crashes', 'pg_net: responses') loop
    if (r.check_name = 'pg_net: responses' and r.failures_24h >= 3) or (r.check_name <> 'pg_net: responses' and r.ok = false) then
      check_name := r.check_name; detail := r.detail; return next;
    end if;
  end loop;
end;
$$;
revoke all on function public.health_problems(boolean) from public, anon, authenticated;

select public.note_migration('20261209030000_plan_limit_alarms.sql');
