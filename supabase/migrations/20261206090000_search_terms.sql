-- Which search terms people use (#574, Dec 6 2026). search_submitted never carried the text;
-- this keeps the words, separately and without a name: no user id, no session, only the
-- device's random analytics id so "how many devices searched this" can be counted. Admins see a
-- term only once 3+ devices searched it (one person typing someone's name never shows), and rows
-- go after 90 days. The app writes through note_search_term(), which normalizes and drops what
-- looks like an email, phone number or URL, so the rules hold whatever a client sends.

create table if not exists public.search_terms (
  id bigint generated always as identity primary key,
  day date not null default ((now() at time zone 'America/Chicago')::date),
  term text not null check (char_length(term) between 2 and 40),
  scope text not null default 'all' check (scope in ('all', 'mine_past')),
  region text check (region is null or region ~ '^[a-z0-9-]{1,40}$'),
  results text not null check (results in ('0', '1-5', '6+')),
  device text not null check (char_length(device) between 8 and 64),
  created_at timestamptz not null default now()
);
create index if not exists search_terms_day on public.search_terms (day);
alter table public.search_terms enable row level security;
revoke all on public.search_terms from anon, authenticated;

-- The one normalization, used by the writer and tested (pgTAP).
create or replace function public.search_term_normalized(p_text text)
returns text
language sql
immutable
set search_path to ''
as $$
  select case
    when t is null or char_length(t) < 2 then null
    when t ~ '[^@\s]+@[^@\s]+\.[a-z]{2,}' then null                     -- an email
    when t ~ '(https?://|www\.|\.(com|net|org|io|app)\b)' then null       -- a link
    when regexp_replace(t, '[^0-9]', '', 'g') ~ '^\d{7,}$' then null    -- a phone number
    else left(t, 40)
  end
  from (select lower(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'))) as t) s
$$;

create or replace function public.note_search_term(p_term text, p_scope text, p_region text, p_results integer, p_device text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_term text := public.search_term_normalized(p_term);
begin
  if v_term is null or p_device is null or char_length(p_device) not between 8 and 64 then return; end if;
  if not public.check_rate_limit('search_term:' || md5(p_device), 60, 3600) then return; end if;
  insert into public.search_terms (term, scope, region, results, device)
  values (
    v_term,
    case when p_scope = 'mine_past' then 'mine_past' else 'all' end,
    case when p_region ~ '^[a-z0-9-]{1,40}$' then p_region end,
    case when coalesce(p_results, 0) <= 0 then '0' when p_results <= 5 then '1-5' else '6+' end,
    p_device
  );
end;
$$;
revoke execute on function public.note_search_term(text, text, text, integer, text) from public;
grant execute on function public.note_search_term(text, text, text, integer, text) to anon, authenticated;

-- Admins: terms searched on 3+ devices in the range (America/Chicago days), most searched first,
-- with how often nothing was found; and the terms that most often found nothing.
create or replace function public.admin_search_terms(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v jsonb;
begin
  if not public.current_user_is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  with t as (
    select term, count(*)::int as searches, count(distinct device)::int as devices,
           count(*) filter (where results = '0')::int as empty
      from public.search_terms
     where day between p_from and p_to
     group by term
    having count(distinct device) >= 3
  )
  select jsonb_build_object(
    'min_devices', 3,
    'searches', (select count(*)::int from public.search_terms where day between p_from and p_to),
    'terms', coalesce((select jsonb_agg(jsonb_build_object('term', term, 'searches', searches, 'devices', devices, 'empty', empty) order by searches desc, term)
                         from (select * from t order by searches desc, term limit 25) x), '[]'::jsonb),
    'no_results', coalesce((select jsonb_agg(jsonb_build_object('term', term, 'searches', searches, 'devices', devices, 'empty', empty) order by empty desc, term)
                              from (select * from t where empty > 0 order by empty desc, term limit 10) y), '[]'::jsonb)
  ) into v;
  return v;
end;
$$;
revoke execute on function public.admin_search_terms(date, date) from public, anon;
grant execute on function public.admin_search_terms(date, date) to authenticated;

create or replace function public.prune_search_terms()
returns void
language sql
security definer
set search_path to ''
as $$ delete from public.search_terms where day < (now() at time zone 'America/Chicago')::date - 90 $$;
revoke execute on function public.prune_search_terms() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'prune-search-terms') then
    perform cron.unschedule('prune-search-terms');
  end if;
  perform cron.schedule('prune-search-terms', '41 4 * * *', $job$select public.prune_search_terms()$job$);
end $$;

select public.note_migration('20261206090000_search_terms.sql');
