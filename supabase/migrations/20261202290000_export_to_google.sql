-- Export to Google Cloud (Dec 2 2026).
--
-- A GitHub Action (.github/workflows/export-google.yml) copies usage history to BigQuery every
-- night (no account or device ids: summaries and events without user_id, anon_id, session_id) and
-- a pg_dump of the public schema to a private Cloud Storage bucket every week (deleted after 35
-- days). It reads live as export_reader: read-only, sees every row (bypassrls, like a backup must),
-- and can write nothing but its own "I ran" mark through note_export_run().
--
-- export_reader is created without a login. The owner turns it on once, in the SQL editor:
--   alter role export_reader with login password '<a long random password>';
-- and saves the pooler URL as the GitHub secret EXPORT_DB_URL. The workflow skips with a notice
-- until then.
--
-- Guard: health_problems() reports an export that stopped (nightly 48 h, weekly 9 days), so the
-- alert push says so. A kind is checked only after its first successful run.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'export_reader') then
    create role export_reader nologin bypassrls;
  end if;
end $$;
grant usage on schema public to export_reader;
grant select on all tables in schema public to export_reader;
grant select on all sequences in schema public to export_reader;
alter default privileges in schema public grant select on tables to export_reader;
alter default privileges in schema public grant select on sequences to export_reader;

create table if not exists public.export_runs (
  kind text primary key check (kind in ('nightly', 'weekly')),
  last_ok_at timestamptz not null,
  detail text
);
alter table public.export_runs enable row level security;
revoke all on public.export_runs from anon, authenticated;

/** The last step of the export workflow: it ran. The only write export_reader can make. */
create or replace function public.note_export_run(p_kind text, p_detail text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_kind not in ('nightly', 'weekly') then
    raise exception 'unknown export kind %', p_kind using errcode = '22023';
  end if;
  insert into public.export_runs (kind, last_ok_at, detail) values (p_kind, now(), left(p_detail, 500))
  on conflict (kind) do update set last_ok_at = excluded.last_ok_at, detail = excluded.detail;
end;
$function$;
revoke all on function public.note_export_run(text, text) from public, anon, authenticated;
grant execute on function public.note_export_run(text, text) to export_reader;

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

  -- The rest of job_health(): points, crashes, webhook calls.
  for r in select * from public.job_health() h where h.check_name in ('points: unpaid attendees', 'app: crashes', 'pg_net: responses') loop
    if (r.check_name = 'pg_net: responses' and r.failures_24h >= 3) or (r.check_name <> 'pg_net: responses' and r.ok = false) then
      check_name := r.check_name; detail := r.detail; return next;
    end if;
  end loop;
end;
$$;
revoke all on function public.health_problems(boolean) from public, anon, authenticated;

select public.note_migration('20261202290000_export_to_google.sql');
