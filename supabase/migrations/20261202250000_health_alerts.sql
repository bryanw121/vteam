-- Alerts to Bryan's phone and email when something is down (Dec 2 2026).
--
-- GitHub's scheduled monitors (production watch, server and job health, every 30 min to 3 h)
-- were running about once a day: GitHub runs scheduled workflows best-effort, and their failure
-- emails were the only alert. This runs inside the database every 5 minutes, which pg_cron does
-- reliably, and sends a push (ntfy) when a check starts failing, every 12
-- hours while it still fails, and when it recovers. A check must fail on two runs in a row
-- (about 10 minutes) before anyone is woken up.
--
-- What it checks (health_problems()): the site answers; every cron job ran within its limit
-- (alert_job_expectations, the same limits as scripts/job-health.mjs: a unit test keeps them
-- equal); outside sessions and programs imports are fresh; Squarespace checks run while players
-- wait to pay; points are paid; app crashes; webhook calls fail.
--
-- alert_config.email stays null: ntfy.sh refuses email from anonymous senders (400, 40053).
-- Only a project with an alert_config row sends anything (live). Beta has none, so it never
-- notifies. If the database itself stops, nothing here can say so: alert_heartbeat_url (a Vault
-- secret, optional) is pinged every run for an outside dead-man's switch.

create table public.alert_config (
  id boolean primary key default true check (id),
  ntfy_topic text not null check (ntfy_topic ~ '^[A-Za-z0-9_-]{8,64}$'),
  email text,
  site_url text not null default 'https://vteamvolleyball.com/version.json'
);
alter table public.alert_config enable row level security;
revoke all on public.alert_config from anon, authenticated;

create table public.alert_state (
  check_name text primary key,
  fail_runs integer not null default 0,
  failing boolean not null default false,
  failing_since timestamptz,
  notified_at timestamptz,
  detail text,
  updated_at timestamptz not null default now()
);
alter table public.alert_state enable row level security;
revoke all on public.alert_state from anon, authenticated;

create table public.alert_job_expectations (
  jobname text primary key,
  max_age_minutes integer not null check (max_age_minutes > 0)
);
alter table public.alert_job_expectations enable row level security;
revoke all on public.alert_job_expectations from anon, authenticated;
insert into public.alert_job_expectations (jobname, max_age_minutes) values
  ('award-event-points', 45),
  ('event-reminders', 30),
  ('new-game-alerts', 30),
  ('ingest-schelagg-feed', 150),
  ('ingest-schelagg-programs', 270),
  ('kudos-reminders', 30),
  ('prune-app-events', 1560),
  ('prune-app-online', 1560),
  ('payment-holds', 10),
  ('prune-rate-limits', 150),
  ('sample-app-online', 10),
  ('vclub-maintenance-cleanup', 1560),
  ('health-alerts', 20);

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

  -- The rest of job_health(): points, crashes, webhook calls.
  for r in select * from public.job_health() h where h.check_name in ('points: unpaid attendees', 'app: crashes', 'pg_net: responses') loop
    if (r.check_name = 'pg_net: responses' and r.failures_24h >= 3) or (r.check_name <> 'pg_net: responses' and r.ok = false) then
      check_name := r.check_name; detail := r.detail; return next;
    end if;
  end loop;
end;
$$;
revoke all on function public.health_problems(boolean) from public, anon, authenticated;

/** The timer: compare with the last run, notify on changes. Returns how many notices it sent. */
create or replace function public.run_health_alerts(p_probe_site boolean default true)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  cfg record; p record; s record;
  new_lines text[] := '{}'; still_lines text[] := '{}'; ok_lines text[] := '{}';
  v_now timestamptz := now(); v_sent integer := 0; v_hb text;
begin
  -- Dead-man's switch: an outside service that alerts when these pings stop.
  if exists (select 1 from pg_extension where extname = 'pg_net') then
    select decrypted_secret into v_hb from vault.decrypted_secrets where name = 'alert_heartbeat_url';
    if v_hb is not null then perform net.http_get(url := v_hb); end if;
  end if;

  select * into cfg from public.alert_config;
  if not found then return 0; end if;

  create temp table if not exists pg_temp.health_now (check_name text primary key, detail text) on commit drop;
  delete from pg_temp.health_now;
  insert into pg_temp.health_now select distinct on (h.check_name) h.check_name, h.detail from public.health_problems(p_probe_site) h;

  -- Failing now.
  for p in select * from pg_temp.health_now loop
    insert into public.alert_state as a (check_name, fail_runs, detail, updated_at)
    values (p.check_name, 1, p.detail, v_now)
    on conflict (check_name) do update set fail_runs = a.fail_runs + 1, detail = excluded.detail, updated_at = v_now
    returning * into s;
    if s.fail_runs >= 2 and not s.failing then
      update public.alert_state set failing = true, failing_since = v_now, notified_at = v_now where check_name = s.check_name;
      new_lines := new_lines || (s.check_name || ': ' || coalesce(s.detail, ''));
    elsif s.failing and s.notified_at < v_now - interval '12 hours' then
      update public.alert_state set notified_at = v_now where check_name = s.check_name;
      still_lines := still_lines || (s.check_name || ': ' || coalesce(s.detail, '') || ' (since '
        || to_char(s.failing_since at time zone 'America/Chicago', 'Mon DD HH12:MI AM') || ')');
    end if;
  end loop;

  -- Recovered (or a single blip that cleared before it counted).
  for s in select * from public.alert_state a where not exists (select 1 from pg_temp.health_now n where n.check_name = a.check_name) loop
    if s.failing then
      ok_lines := ok_lines || (s.check_name || ' (down ' ||
        greatest(1, round(extract(epoch from (v_now - s.failing_since)) / 60))::text || ' min)');
    end if;
    delete from public.alert_state where check_name = s.check_name;
  end loop;

  if not exists (select 1 from pg_extension where extname = 'pg_net') then return 0; end if;

  if cardinality(new_lines) + cardinality(still_lines) > 0 then
    perform net.http_post(url := 'https://ntfy.sh/', body := jsonb_strip_nulls(jsonb_build_object(
      'topic', cfg.ntfy_topic,
      'title', case when cardinality(new_lines) > 0 then 'vteam: ' || cardinality(new_lines) || ' problem' || case when cardinality(new_lines) > 1 then 's' else '' end
                    else 'vteam: still broken' end,
      'message', array_to_string(new_lines || still_lines, E'\n'),
      'priority', case when cardinality(new_lines) > 0 then 5 else 4 end,
      'tags', jsonb_build_array('rotating_light'),
      'email', cfg.email)));
    v_sent := v_sent + 1;
  end if;
  if cardinality(ok_lines) > 0 then
    perform net.http_post(url := 'https://ntfy.sh/', body := jsonb_strip_nulls(jsonb_build_object(
      'topic', cfg.ntfy_topic,
      'title', 'vteam: back to normal',
      'message', array_to_string(ok_lines, E'\n'),
      'priority', 3,
      'tags', jsonb_build_array('white_check_mark'),
      'email', cfg.email)));
    v_sent := v_sent + 1;
  end if;
  return v_sent;
end;
$$;
revoke all on function public.run_health_alerts(boolean) from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron not installed; schedule health-alerts manually';
    return;
  end if;
  perform cron.unschedule(jobid) from cron.job where jobname = 'health-alerts';
  perform cron.schedule('health-alerts', '*/5 * * * *', 'select public.run_health_alerts();');
end
$$;

select public.note_migration('20261202250000_health_alerts.sql');
