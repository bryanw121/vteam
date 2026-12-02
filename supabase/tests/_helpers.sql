-- Shared pgTAP helpers for database logic tests (#150).
create schema if not exists tests;

create or replace function tests.create_user(p_name text)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data, aud, role, created_at, updated_at)
  values (
    v_id,
    p_name || '+' || substr(v_id::text, 1, 8) || '@example.test',
    jsonb_build_object('username', p_name || '_' || substr(v_id::text, 1, 6), 'first_name', p_name),
    'authenticated',
    'authenticated',
    now(),
    now()
  );
  -- The schema dump covers public only, so auth.users has no handle_new_user
  -- trigger here: create the profile row the trigger would have created.
  insert into public.profiles (id, username, terms_accepted_at, terms_version)
  values (v_id, lower(p_name || '_' || substr(v_id::text, 1, 6)), now(), '2026-10-27')
  on conflict (id) do nothing;
  return v_id;
end;
$$;

create or replace function tests.create_event(
  p_host uuid,
  p_starts_at timestamptz,
  p_duration int default 120,
  p_max int default 12,
  p_tag_names text[] default '{}'
)
returns uuid
language plpgsql
as $$
declare
  v_event_id uuid;
begin
  insert into public.events (created_by, title, event_date, duration_minutes, max_attendees, location)
  values (p_host, 'Test Event', p_starts_at, p_duration, p_max, 'Test Court')
  returning id into v_event_id;

  if array_length(p_tag_names, 1) > 0 then
    insert into public.event_tags (event_id, tag_id)
    select v_event_id, t.id
    from public.tags t
    where lower(t.name) = any(select lower(x) from unnest(p_tag_names) x);
  end if;

  return v_event_id;
end;
$$;

create or replace function tests.as_user(p_user uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user::text, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

select plan(1);
select pass('pgTAP test helpers installed');
select * from finish();
