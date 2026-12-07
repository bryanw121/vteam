-- #596: schema_fingerprint() took 64% of the app roles' database time on live (CI and the Vercel
-- gate polled it every 2 minutes; ~0.3 s a call, callable with the public anon key). The gate now
-- polls the migration ledger; this keeps the fingerprint itself cheap: one saved copy, rebuilt when
-- the ledger changes (a migration ran or was rolled back) or after 10 minutes, under a lock so
-- concurrent misses build it once. DDL run by hand outside the ledger shows up within 10 minutes.

create table if not exists public.schema_fingerprint_cache (
  id boolean primary key default true check (id),
  computed_at timestamptz not null,
  ledger_key text not null,
  map jsonb not null
);
alter table public.schema_fingerprint_cache enable row level security;
revoke all on table public.schema_fingerprint_cache from public, anon, authenticated;

-- Today's body, under a new name: what the cache stores (and what migration-roundtrip.mjs compares).
create or replace function public.schema_fingerprint_uncached()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  with items(k, v) as (
    -- columns
    select 'column:' || c.table_name || '.' || c.column_name,
           md5(concat_ws('|', c.data_type, c.udt_name, c.is_nullable, c.column_default, c.is_identity, c.identity_generation, c.is_generated, c.generation_expression, c.character_maximum_length::text))
    from information_schema.columns c
    where c.table_schema = 'public'
    union all
    -- tables, RLS flags, table grants
    select 'table:' || cl.relname,
           md5(concat_ws('|', cl.relkind::text, cl.relrowsecurity::text, cl.relforcerowsecurity::text, cl.relreplident::text, array_to_string(cl.reloptions, ','),
                         (select string_agg(a::text, ',' order by a::text) from unnest(coalesce(cl.relacl, '{}'::aclitem[])) a)))
    from pg_class cl join pg_namespace n on n.oid = cl.relnamespace
    where n.nspname = 'public' and cl.relkind in ('r', 'p', 'v', 'm', 'S')
    union all
    -- column grants
    select 'colgrant:' || cl.relname || '.' || a.attname,
           md5((select string_agg(x::text, ',' order by x::text) from unnest(a.attacl) x))
    from pg_attribute a join pg_class cl on cl.oid = a.attrelid join pg_namespace n on n.oid = cl.relnamespace
    where n.nspname = 'public' and a.attacl is not null and a.attnum > 0 and not a.attisdropped
    union all
    -- constraints
    select 'constraint:' || cl.relname || '.' || co.conname, md5(pg_get_constraintdef(co.oid))
    from pg_constraint co join pg_class cl on cl.oid = co.conrelid join pg_namespace n on n.oid = cl.relnamespace
    where n.nspname = 'public'
    union all
    -- indexes
    select 'index:' || i.indexname, md5(i.indexdef)
    from pg_indexes i where i.schemaname = 'public'
    union all
    -- views
    select 'view:' || v.viewname, md5(v.definition)
    from pg_views v where v.schemaname = 'public'
    union all
    -- functions (definition + execute grants)
    select 'function:' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
           md5(pg_get_functiondef(p.oid) || '|' || coalesce((select string_agg(a::text, ',' order by a::text) from unnest(p.proacl) a), ''))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind in ('f', 'p')
    union all
    -- triggers on public tables and on auth.users
    select 'trigger:' || n.nspname || '.' || cl.relname || '.' || t.tgname, md5(pg_get_triggerdef(t.oid))
    from pg_trigger t join pg_class cl on cl.oid = t.tgrelid join pg_namespace n on n.oid = cl.relnamespace
    where not t.tgisinternal and (n.nspname = 'public' or (n.nspname = 'auth' and cl.relname = 'users'))
    union all
    -- policies
    select 'policy:' || p.schemaname || '.' || p.tablename || '.' || p.policyname,
           md5(concat_ws('|', p.permissive, array_to_string(p.roles, ','), p.cmd, p.qual, p.with_check))
    from pg_policies p where p.schemaname in ('public', 'storage')
    union all
    -- realtime publication
    select 'publication:' || pt.pubname || '.' || pt.schemaname || '.' || pt.tablename, md5('1')
    from pg_publication_tables pt where pt.pubname = 'supabase_realtime'
    union all
    -- enums
    select 'enum:' || t.typname, md5((select string_agg(e.enumlabel, ',' order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid))
    from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typtype = 'e'
    union all
    -- extensions (names only: versions differ by Postgres minor)
    select 'extension:' || e.extname, md5('1') from pg_extension e
    union all
    -- storage buckets
    select 'bucket:' || b.id, md5(concat_ws('|', b.public::text, b.file_size_limit::text, array_to_string(b.allowed_mime_types, ',')))
    from storage.buckets b
    union all
    -- pg_cron jobs: command and on/off, not the schedule (beta runs its timers less often, see CLAUDE.md)
    select 'cron:' || j.jobname, md5(concat_ws('|', j.command, j.active::text))
    from cron.job j
    union all
    -- reference data
    select 'rows:tags', md5(coalesce((select string_agg(to_jsonb(t)::text, ',' order by t.id::text) from public.tags t), ''))
    union all
    select 'rows:major_cities', md5(coalesce((select string_agg(to_jsonb(m)::text, ',' order by m.id::text) from public.major_cities m), ''))
    union all
    select 'rows:app_config', md5(coalesce((select string_agg(to_jsonb(a)::text, ',' order by a.platform::text) from public.app_config a), ''))
  )
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from items where k is not null;
$$;

comment on function public.schema_fingerprint_uncached() is
  'The schema fingerprint computed now (no cache). service_role only; schema_fingerprint() serves a saved copy.';
revoke all on function public.schema_fingerprint_uncached() from public, anon, authenticated;
grant execute on function public.schema_fingerprint_uncached() to service_role;

create or replace function public.schema_fingerprint()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_row public.schema_fingerprint_cache;
  v_map jsonb;
begin
  select md5(coalesce(string_agg(name, ',' order by name), '')) into v_key from public.applied_migrations;
  select * into v_row from public.schema_fingerprint_cache where id;
  if found and v_row.ledger_key = v_key and v_row.computed_at > clock_timestamp() - interval '10 minutes' then
    return v_row.map;
  end if;
  -- One builder at a time; the others wait, then find the fresh copy.
  perform pg_catalog.pg_advisory_xact_lock(596596);
  select * into v_row from public.schema_fingerprint_cache where id;
  if found and v_row.ledger_key = v_key and v_row.computed_at > clock_timestamp() - interval '10 minutes' then
    return v_row.map;
  end if;
  insert into public.schema_fingerprint_cache (id, computed_at, ledger_key, map)
  values (true, clock_timestamp(), v_key, public.schema_fingerprint_uncached())
  on conflict (id) do update set computed_at = excluded.computed_at, ledger_key = excluded.ledger_key, map = excluded.map
  returning map into v_map;
  return v_map;
end;
$$;

comment on function public.schema_fingerprint() is
  'md5 per schema object (tables, columns, constraints, indexes, views, functions, triggers, policies, grants, publication, buckets, cron, reference rows). CI compares live vs beta (scripts/schema-drift.mjs). Served from schema_fingerprint_cache (#596).';
revoke all on function public.schema_fingerprint() from public;
grant execute on function public.schema_fingerprint() to anon, authenticated, service_role;

select public.note_migration('20261207010000_schema_fingerprint_cache.sql');
