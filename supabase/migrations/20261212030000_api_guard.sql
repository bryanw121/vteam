-- Throttle reads at the database (#554; design: project doc protection-mcp-private-repos-design,
-- section 2). Anyone can copy every game, roster and public profile through PostgREST with the anon
-- key every app and page ships; reads had no throttle, only writes (rate_limits).
--
-- public.api_guard() is a PostgREST pre-request function: it runs before every REST and RPC call,
-- with no new service and no extra hop. It counts each caller in two windows (10 seconds and an
-- hour) in an UNLOGGED table (no WAL; one upsert per request):
--   caller   = 'u:' || auth.uid() when signed in; 'c:<client_id>:<uid>' for an MCP / partner token
--              (its client_id claim); else 'g:' || md5 of the first x-forwarded-for address (the raw
--              address is never stored).
--   limits   = guest 60 / 10 s and 600 / hour; signed in 120 / 10 s and 3,000 / hour (examples from
--              the design, to be tuned from a week of real counts). service_role and postgres pass.
-- Mode comes from the role setting `app.api_guard_mode` on `authenticator`:
--   off     (default) returns at once;
--   log     counts and records what would have been blocked in api_guard_daily (would_block);
--   enforce answers 429 (PT429) with Retry-After.
-- Rollout, by design: this migration attaches the hook and turns on `log` ONLY on beta (where
-- beta_meta exists). Live gets the function and tables but no hook, so nothing changes there. After a
-- week of counts and the Events latency check, a later PR attaches it on live (log, then enforce).
-- Any error inside the guard is swallowed: a bug here must never take the API down.

create unlogged table if not exists public.api_guard_buckets (
  caller text primary key,
  burst_start timestamptz not null,
  burst_count integer not null,
  hour_start timestamptz not null,
  hour_count integer not null
);
comment on table public.api_guard_buckets is 'Read throttle counters per caller (#554): 10-second and hourly windows. Unlogged, service-only; written by api_guard().';

create table if not exists public.api_guard_daily (
  day date not null,
  tier text not null check (tier in ('guest', 'player', 'client')),
  requests bigint not null default 0,
  would_block bigint not null default 0,
  primary key (day, tier)
);
comment on table public.api_guard_daily is 'Read throttle totals per day and caller tier (#554): requests and how many the limits would block. Service-only.';

alter table public.api_guard_buckets enable row level security;
alter table public.api_guard_daily enable row level security;
revoke all on table public.api_guard_buckets, public.api_guard_daily from anon, authenticated;

-- Pure decision, so pgTAP can check it without PostgREST: the limits for a tier.
create or replace function public.api_guard_limits(p_tier text)
returns table (burst integer, hourly integer)
language sql
immutable
set search_path to ''
as $$
  select case p_tier when 'guest' then 60 else 120 end,
         case p_tier when 'guest' then 600 else 3000 end
$$;

-- Counts one request for `p_caller` and says whether the limits are over (true = over).
create or replace function public.api_guard_count(p_caller text, p_tier text, p_now timestamptz default clock_timestamp())
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_burst_start timestamptz := to_timestamp(floor(extract(epoch from p_now) / 10) * 10);
  v_hour_start timestamptz := date_trunc('hour', p_now);
  v_row public.api_guard_buckets;
  v_lim record;
  v_over boolean;
begin
  insert into public.api_guard_buckets as b (caller, burst_start, burst_count, hour_start, hour_count)
  values (p_caller, v_burst_start, 1, v_hour_start, 1)
  on conflict (caller) do update set
    burst_count = case when b.burst_start = excluded.burst_start then b.burst_count + 1 else 1 end,
    burst_start = excluded.burst_start,
    hour_count = case when b.hour_start = excluded.hour_start then b.hour_count + 1 else 1 end,
    hour_start = excluded.hour_start
  returning * into v_row;
  select * into v_lim from public.api_guard_limits(p_tier);
  v_over := v_row.burst_count > v_lim.burst or v_row.hour_count > v_lim.hourly;
  insert into public.api_guard_daily as d (day, tier, requests, would_block)
  values ((p_now at time zone 'UTC')::date, p_tier, 1, case when v_over then 1 else 0 end)
  on conflict (day, tier) do update set
    requests = d.requests + 1,
    would_block = d.would_block + excluded.would_block;
  return v_over;
end;
$$;

revoke all on function public.api_guard_count(text, text, timestamptz) from public, anon, authenticated;

create or replace function public.api_guard()
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_mode text := coalesce(nullif(current_setting('app.api_guard_mode', true), ''), 'off');
  v_role text := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_setting('request.jwt.claims', true)::jsonb ->> 'role', 'anon');
  v_claims jsonb;
  v_uid text;
  v_client text;
  v_ip text;
  v_caller text;
  v_tier text;
  v_over boolean := false;
begin
  if v_mode = 'off' or v_role in ('service_role', 'postgres', 'supabase_admin') then
    return;
  end if;
  begin
    v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
    v_uid := v_claims ->> 'sub';
    v_client := v_claims ->> 'client_id';
    if v_uid is not null and v_client is not null then
      v_caller := 'c:' || v_client || ':' || v_uid; v_tier := 'client';
    elsif v_uid is not null then
      v_caller := 'u:' || v_uid; v_tier := 'player';
    else
      v_ip := btrim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for', ''), ',', 1));
      v_caller := 'g:' || md5('vteam-api-guard:' || coalesce(nullif(v_ip, ''), 'unknown')); v_tier := 'guest';
    end if;
    v_over := public.api_guard_count(v_caller, v_tier);
  exception when others then
    -- Never let the throttle break the API.
    return;
  end;
  if v_over and v_mode = 'enforce' then
    perform set_config('response.headers', '[{"Retry-After": "10"}]', true);
    raise sqlstate 'PT429' using message = 'Too many requests. Try again in a few seconds.';
  end if;
end;
$$;

comment on function public.api_guard() is 'PostgREST pre-request read throttle (#554). Mode from the authenticator role setting app.api_guard_mode: off | log | enforce.';
revoke all on function public.api_guard() from public;
grant execute on function public.api_guard() to anon, authenticated, service_role;

-- Beta only: attach the hook in log mode. Live keeps no hook until a later PR, after a week of counts.
do $$
begin
  if to_regnamespace('beta_meta') is null then
    return;
  end if;
  execute 'alter role authenticator set pgrst.db_pre_request = ''public.api_guard''';
  execute 'alter role authenticator set app.api_guard_mode = ''log''';
  notify pgrst, 'reload config';
exception when insufficient_privilege then
  raise notice 'api_guard: could not attach the hook (%); attach it by hand on beta', sqlerrm;
end
$$;

select public.note_migration('20261212030000_api_guard.sql');
