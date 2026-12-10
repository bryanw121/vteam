-- Every spot in a game says how it was filled, and the alerts watch the rosters (Dec 9 2026).
--
-- On Dec 8 two people who never opened vteam were put in a game by the Squarespace sync, and
-- nothing noticed: Bryan found it by looking. The rule this holds: nobody is in a game unless they
-- joined themselves, someone added them, or they joined and then paid.
--
-- 1. event_attendees.joined_via, set by the database on insert (never by the caller, never changed):
--      self    the player's own signed-in request (Join in the app, credit, team pass)
--      added   another player or the host added them (add_player_plus_one, team spots: added_by)
--      rejoined server-side, back in after their hold ran out, for a player who joined and then
--               paid (admit_paid_player). Not 'paid': the roster is public and payments aren't.
--      unknown anything else: refused from the app (a player's own request), recorded and
--              alerted on from server-side code
--    Older rows stay null: from before this was recorded.
-- 2. roster_problems(), part of health_problems() and so of the phone and email alerts:
--      a game over its limit, a player in a paid game with no payment, and a spot filled by an
--      unknown way, for games from the last day on.

alter table public.event_attendees add column if not exists joined_via text
  check (joined_via in ('self', 'added', 'rejoined', 'unknown'));
comment on column public.event_attendees.joined_via is
  'How the spot was filled: self, added, rejoined (back in after joining and paying), unknown. Set by set_attendee_joined_via; null before Dec 9 2026.';

-- Runs as the caller (security invoker), like guard_added_attendee, so current_user tells a player's
-- own request (refused when it isn't theirs) from server-side writers (labelled, and alerted on).
create or replace function public.set_attendee_joined_via()
returns trigger
language plpgsql
set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if TG_OP = 'UPDATE' then
    NEW.joined_via := OLD.joined_via;   -- how someone got in never changes
    return NEW;
  end if;
  NEW.joined_via := case
    when NEW.added_by is not null then 'added'
    when me is not null and me = NEW.user_id then 'self'
    when me is null and exists (
      select 1 from public.event_payment_holds h
       where h.event_id = NEW.event_id and h.user_id = NEW.user_id
         and h.paid_at is not null and h.left_at is null) then 'rejoined'
    else 'unknown'
  end;
  if NEW.joined_via = 'unknown' and current_user in ('authenticated', 'anon') then
    raise exception 'a player joins a game themselves or is added by someone' using errcode = '42501';
  end if;
  return NEW;
end;
$$;

drop trigger if exists event_attendees_joined_via on public.event_attendees;
create trigger event_attendees_joined_via
  before insert or update on public.event_attendees
  for each row execute function public.set_attendee_joined_via();

-- What's wrong with who is in a game, for games that started in the last day or are still to come.
-- Names stay out of it (the alerts go to a phone and an email): the game and how many.
create or replace function public.roster_problems()
returns table (check_name text, detail text)
language sql
stable
security definer
set search_path = public
as $$
  with games as (
    select e.id, e.max_attendees,
           coalesce(nullif(btrim(e.title), ''), 'A game') || ', '
             || to_char((e.event_date at time zone 'UTC') at time zone 'America/Chicago', 'Mon DD') as label
      from public.events e
     where e.cancelled_at is null and e.event_date > (now() at time zone 'UTC') - interval '1 day'
  ),
  over as (
    select 'roster over limit: ' || g.label as check_name,
           n || ' going, limit ' || g.max_attendees as detail
      from games g
      cross join lateral (
        select (select count(*) from public.event_attendees a where a.event_id = g.id and a.status = 'attending')
             + (select count(*) from public.event_guests x where x.event_id = g.id and x.status = 'attending') as n) c
     where g.max_attendees is not null and n > g.max_attendees
  ),
  unpaid as (
    select 'roster unpaid: ' || g.label as check_name,
           count(*) || ' in a paid game with no payment or open hold' as detail
      from games g
      join public.event_payment_links l on l.event_id = g.id
      join public.event_attendees a on a.event_id = g.id and a.status = 'attending'
     where a.added_by is null and a.pass_hold_id is null
       and (a.joined_at at time zone 'UTC') >= l.updated_at          -- joined after the game became paid
       and not exists (select 1 from public.events e where e.id = g.id and e.created_by = a.user_id)
       and not exists (select 1 from public.event_cohosts c where c.event_id = g.id and c.user_id = a.user_id)
       and not exists (select 1 from public.event_payment_holds h
                        where h.event_id = g.id and h.user_id = a.user_id
                          and (h.paid_at is not null or h.released_at is null))
     group by g.label
  ),
  unknown as (
    select 'roster unknown join: ' || g.label as check_name,
           count(*) || ' put in by an unknown way' as detail
      from games g
      join public.event_attendees a on a.event_id = g.id and a.joined_via = 'unknown'
     group by g.label
  )
  select * from over union all select * from unpaid union all select * from unknown
$$;
revoke all on function public.roster_problems() from public, anon, authenticated;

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

  -- The rest of job_health(): points, crashes, webhook calls.
  for r in select * from public.job_health() h where h.check_name in ('points: unpaid attendees', 'app: crashes', 'pg_net: responses') loop
    if (r.check_name = 'pg_net: responses' and r.failures_24h >= 3) or (r.check_name <> 'pg_net: responses' and r.ok = false) then
      check_name := r.check_name; detail := r.detail; return next;
    end if;
  end loop;
end;
$$;
revoke all on function public.health_problems(boolean) from public, anon, authenticated;

select public.note_migration('20261209020000_roster_provenance_and_checks.sql');
