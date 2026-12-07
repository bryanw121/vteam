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
  -- first_name too, like the real trigger copies it from the sign-up metadata (Dec 7 2026: a
  -- scenario reading names got nulls and every check compared empty strings).
  insert into public.profiles (id, username, first_name, terms_accepted_at, terms_version)
  values (v_id, lower(p_name || '_' || substr(v_id::text, 1, 6)), p_name, now(), '2026-10-27')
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

-- ── Pay to join scenarios (#454): set up a paid game and move money in one line each. ──

/** A game linked to a product at `p_store`, priced `p_cents`. */
create or replace function tests.paid_game(
  p_host uuid, p_store uuid, p_starts_at timestamptz, p_cents int default 1200,
  p_max int default 12, p_tag_names text[] default '{}'
)
returns uuid
language plpgsql
as $$
declare v_event uuid := tests.create_event(p_host, p_starts_at, 120, p_max, p_tag_names);
begin
  insert into public.event_payment_links (event_id, store_id, product_id, product_url, product_title, price_cents)
  values (v_event, p_store, 'p-' || substr(v_event::text, 1, 8), 'https://example.com/p', 'Drop-in', p_cents);
  return v_event;
end;
$$;

/** The player joins and their Squarespace order `p_order` comes through, as squarespace-sync sends it. */
create or replace function tests.join_and_pay(p_event uuid, p_user uuid, p_order text, p_cents int default 1200)
returns uuid
language plpgsql
as $$
declare v_hold uuid; v_store uuid;
begin
  insert into public.event_attendees (event_id, user_id) values (p_event, p_user) on conflict do nothing;
  select id into v_hold from public.event_payment_holds where event_id = p_event and user_id = p_user;
  select store_id into v_store from public.event_payment_links where event_id = p_event;
  perform public.record_payment_matches(v_store,
    jsonb_build_array(jsonb_build_object('holdId', v_hold, 'orderId', p_order, 'lineItemId', p_order || '-1', 'amountCents', p_cents)), '[]');
  return v_hold;
end;
$$;

/** The host refunds order `p_order` in Squarespace and the next check sees it. */
create or replace function tests.refund_in_squarespace(p_store uuid, p_order text, p_cents int default 1200)
returns integer
language sql
as $$
  select public.record_payment_refunds(p_store, jsonb_build_array(jsonb_build_object('orderId', p_order, 'refundedCents', p_cents)))
$$;

/** Open play credits the player has at the store. */
create or replace function tests.credits(p_user uuid, p_store uuid)
returns integer
language sql
as $$ select coalesce(sum(spots), 0)::int from public.payment_credits where user_id = p_user and store_id = p_store $$;

/** 'attending', 'waitlisted', or 'out'. */
create or replace function tests.roster_status(p_event uuid, p_user uuid)
returns text
language sql
as $$ select coalesce((select status from public.event_attendees where event_id = p_event and user_id = p_user), 'out') $$;

select plan(1);
select pass('pgTAP test helpers installed');
select * from finish();
