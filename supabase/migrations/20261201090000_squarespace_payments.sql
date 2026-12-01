-- Pay to join with Squarespace (#448), part 1: the server side.
--
-- A host connects a Squarespace store (the key lives in Vault, never in a table a client can
-- read), links a game to one of its products, and a player who joins that game holds their spot
-- for 10 minutes while they pay on the store. The `squarespace-sync` edge function reads the
-- store's orders and marks holds paid (rules: supabase/functions/_shared/squarespaceMatch.ts); a
-- hold nobody paid is released and the oldest waitlisted player moves up into the spot.
--
-- Additive only: no existing table changes shape. A game without a payment link behaves exactly
-- as before.

-- ── Stores ───────────────────────────────────────────────────────────────────
create table public.payment_stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  club_id uuid references public.clubs(id) on delete cascade,
  provider text not null default 'squarespace' check (provider in ('squarespace')),
  name text not null check (char_length(name) between 1 and 200),
  domain text check (domain is null or char_length(domain) <= 255),
  key_secret_id uuid,                                   -- vault.secrets id; service role only
  defaults jsonb not null default '{}'::jsonb,          -- kind of game → product (open_play, tournament)
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);
create index payment_stores_owner_idx on public.payment_stores (owner_id);
create index payment_stores_club_idx on public.payment_stores (club_id) where club_id is not null;
alter table public.payment_stores enable row level security;
revoke all on public.payment_stores from anon, authenticated;
grant select (id, owner_id, club_id, provider, name, domain, defaults, last_synced_at, created_at) on public.payment_stores to authenticated;

/** The caller may use this store: they connected it, or own the club it belongs to. */
create or replace function public.can_use_payment_store(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.payment_stores s
    where s.id = p_store_id
      and (s.owner_id = auth.uid()
        or (s.club_id is not null and exists (
          select 1 from public.club_members m where m.club_id = s.club_id and m.user_id = auth.uid() and m.role = 'owner')))
  )
$$;
revoke all on function public.can_use_payment_store(uuid) from public, anon;
grant execute on function public.can_use_payment_store(uuid) to authenticated;

create policy payment_stores_read on public.payment_stores for select to authenticated
  using (public.can_use_payment_store(id));

-- ── A game's product ─────────────────────────────────────────────────────────
create table public.event_payment_links (
  event_id uuid primary key references public.events(id) on delete cascade,
  store_id uuid not null references public.payment_stores(id) on delete cascade,
  product_id text not null check (char_length(product_id) between 1 and 100),
  variant_id text check (variant_id is null or char_length(variant_id) <= 100),
  product_url text not null check (product_url ~ '^https://' and char_length(product_url) <= 2000),
  product_title text not null check (char_length(product_title) between 1 and 300),
  price_cents integer not null check (price_cents > 0 and price_cents <= 10000000),
  updated_at timestamptz not null default now()
);
create index event_payment_links_store_idx on public.event_payment_links (store_id);
alter table public.event_payment_links enable row level security;
revoke all on public.event_payment_links from anon, authenticated;
-- Guests see the price and where to pay, like the rest of a game.
grant select on public.event_payment_links to anon, authenticated;
create policy event_payment_links_read on public.event_payment_links for select to anon, authenticated using (true);

/** The caller hosts or co-hosts the game. */
create or replace function public.is_event_host_or_cohost(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.events e where e.id = p_event_id and e.created_by = auth.uid())
      or exists (select 1 from public.event_cohosts c where c.event_id = p_event_id and c.user_id = auth.uid())
$$;
revoke all on function public.is_event_host_or_cohost(uuid) from public, anon;
grant execute on function public.is_event_host_or_cohost(uuid) to authenticated;

/** Link a game to a store product (or unlink it with p_store_id null). Host or co-host only. */
create or replace function public.set_event_payment_link(
  p_event_id uuid, p_store_id uuid, p_product_id text, p_variant_id text,
  p_product_url text, p_product_title text, p_price_cents integer
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_event_host_or_cohost(p_event_id) then
    raise exception 'only the host can set how players pay' using errcode = '42501';
  end if;
  if p_store_id is null then
    delete from public.event_payment_links where event_id = p_event_id;
    return;
  end if;
  if not public.can_use_payment_store(p_store_id) then
    raise exception 'not your store' using errcode = '42501';
  end if;
  insert into public.event_payment_links (event_id, store_id, product_id, variant_id, product_url, product_title, price_cents, updated_at)
  values (p_event_id, p_store_id, p_product_id, nullif(p_variant_id, ''), p_product_url, p_product_title, p_price_cents, now())
  on conflict (event_id) do update set
    store_id = excluded.store_id, product_id = excluded.product_id, variant_id = excluded.variant_id,
    product_url = excluded.product_url, product_title = excluded.product_title,
    price_cents = excluded.price_cents, updated_at = now();
  -- The game's own price follows the product's, so cards, chips and link previews say the same.
  update public.events set price = p_price_cents / 100.0 where id = p_event_id and price is distinct from p_price_cents / 100.0;
end;
$$;
revoke all on function public.set_event_payment_link(uuid, uuid, text, text, text, text, integer) from public, anon;
grant execute on function public.set_event_payment_link(uuid, uuid, text, text, text, text, integer) to authenticated;

-- ── Holds ────────────────────────────────────────────────────────────────────
create table public.event_payment_holds (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  held_at timestamptz not null default now(),
  expires_at timestamptz not null,
  paid_at timestamptz,
  order_id text,
  line_item_id text,
  alt_email text check (alt_email is null or (char_length(alt_email) <= 320 and alt_email like '%@%')),
  released_at timestamptz,
  -- When the 5-minutes-left push went out (once per hold).
  reminded_at timestamptz,
  unique (event_id, user_id)
);
create index event_payment_holds_open_idx on public.event_payment_holds (expires_at) where paid_at is null and released_at is null;
alter table public.event_payment_holds enable row level security;
revoke all on public.event_payment_holds from anon, authenticated;
grant select on public.event_payment_holds to authenticated;
create policy event_payment_holds_read on public.event_payment_holds for select to authenticated
  using (user_id = auth.uid() or public.is_event_host_or_cohost(event_id));

/** How long a spot is held while the player pays. Fixed: hosts can't change it (#448). */
create or replace function public.payment_hold_minutes() returns integer language sql immutable as $$ select 10 $$;

/** A player who goes in on a paid game (joins, or moves up from the waitlist) gets a hold. */
create or replace function public.start_payment_hold()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if NEW.status is distinct from 'attending' then return NEW; end if;
  if TG_OP = 'UPDATE' and OLD.status = 'attending' then return NEW; end if;
  if not exists (select 1 from public.event_payment_links l where l.event_id = NEW.event_id) then return NEW; end if;
  -- The host and co-hosts don't pay to play their own game.
  if exists (select 1 from public.events e where e.id = NEW.event_id and e.created_by = NEW.user_id)
     or exists (select 1 from public.event_cohosts c where c.event_id = NEW.event_id and c.user_id = NEW.user_id) then
    return NEW;
  end if;
  insert into public.event_payment_holds (event_id, user_id, held_at, expires_at)
  values (NEW.event_id, NEW.user_id, now(), now() + make_interval(mins => public.payment_hold_minutes()))
  on conflict (event_id, user_id) do update
    set held_at = now(), expires_at = now() + make_interval(mins => public.payment_hold_minutes()), released_at = null
    where public.event_payment_holds.paid_at is null;
  return NEW;
end;
$$;
create trigger trg_event_attendees_payment_hold
  after insert or update of status on public.event_attendees
  for each row execute function public.start_payment_hold();

/** "Paid with a different email?": the player adds the email they paid with. */
create or replace function public.set_payment_alt_email(p_event_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_email text := lower(trim(p_email));
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 320 then
    raise exception 'not an email address' using errcode = '22023';
  end if;
  perform public.enforce_rate_limit('payalt:' || auth.uid()::text, 10, 3600);
  update public.event_payment_holds set alt_email = v_email
   where event_id = p_event_id and user_id = auth.uid() and paid_at is null;
  if not found then raise exception 'no payment waiting for this game' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.set_payment_alt_email(uuid, text) from public, anon;
grant execute on function public.set_payment_alt_email(uuid, text) to authenticated;

/**
 * Release holds nobody paid: the player leaves the game and the oldest waitlisted player moves
 * up (and gets a hold of their own). Run every minute by pg_cron (payment-holds). A hold is
 * released 2 minutes after it runs out, so an order placed in the last minute is seen by the
 * order check (which the same job starts after this) before the spot goes.
 */
create or replace function public.release_expired_payment_holds()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  h record;
  released integer := 0;
  next_up uuid;
begin
  for h in
    select id, event_id, user_id from public.event_payment_holds
     where paid_at is null and released_at is null and expires_at < now() - interval '2 minutes'
     order by expires_at
     for update skip locked
  loop
    update public.event_payment_holds set released_at = now() where id = h.id;
    delete from public.event_attendees where event_id = h.event_id and user_id = h.user_id and status = 'attending';
    if found then
      released := released + 1;
      insert into public.notifications (user_id, notification_type, title, body, data)
      select h.user_id, 'payment_hold', 'Time ran out to pay',
             btrim(e.title) || ': join again to pay and play.',
             jsonb_build_object('event_id', h.event_id, 'deep_link', '/event/' || h.event_id::text)
        from public.events e where e.id = h.event_id;
      perform pg_advisory_xact_lock(hashtextextended('event_capacity:' || h.event_id::text, 0));
      select a.user_id into next_up from public.event_attendees a
       where a.event_id = h.event_id and a.status = 'waitlisted'
       order by a.joined_at nulls last, a.user_id limit 1;
      if next_up is not null then
        update public.event_attendees set status = 'attending' where event_id = h.event_id and user_id = next_up;
      end if;
    end if;
  end loop;
  return released;
end;
$$;
revoke all on function public.release_expired_payment_holds() from public, anon, authenticated;

/** The 5-minutes-left push (a notification row; the push webhook sends it), once per hold. */
create or replace function public.remind_payment_holds()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  with due as (
    update public.event_payment_holds h set reminded_at = now()
     where h.paid_at is null and h.released_at is null and h.reminded_at is null
       and h.expires_at > now() and h.expires_at <= now() + interval '5 minutes'
    returning h.user_id, h.event_id, h.expires_at
  )
  insert into public.notifications (user_id, notification_type, title, body, data)
  select d.user_id, 'payment_hold',
         greatest(1, ceil(extract(epoch from d.expires_at - now()) / 60))::int || ' min left to pay',
         btrim(e.title) || ': pay on Squarespace to get in.',
         jsonb_build_object('event_id', d.event_id, 'deep_link', '/event/' || d.event_id::text)
    from due d join public.events e on e.id = d.event_id;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.remind_payment_holds() from public, anon, authenticated;

-- The new notification type (same list as 20261126040000, plus payment_hold).
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold'
  ])
);

-- ── Order items vteam has seen ───────────────────────────────────────────────
create table public.payment_order_items (
  store_id uuid not null references public.payment_stores(id) on delete cascade,
  order_id text not null,
  line_item_id text not null,
  order_number text,
  email text,
  amount_cents integer,
  product_id text,
  status text not null check (status in ('matched', 'unmatched', 'assigned', 'dismissed')),
  reason text check (reason is null or reason in ('no-hold', 'amount', 'late', 'extra')),
  hold_id uuid references public.event_payment_holds(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (store_id, order_id, line_item_id)
);
alter table public.payment_order_items enable row level security;
revoke all on public.payment_order_items from anon, authenticated;
grant select on public.payment_order_items to authenticated;
-- The host's Not matched list: only people who can use the store see its orders.
create policy payment_order_items_read on public.payment_order_items for select to authenticated
  using (public.can_use_payment_store(store_id));

/**
 * Record what squarespace-sync found, in one call (service role only): matched items mark their
 * hold paid; the rest are kept for the host. An item already recorded is skipped.
 */
/** A player who paid is in: attending, even over the game's limit (#448). Service-side only. */
create or replace function public.admit_paid_player(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.event_attendees (event_id, user_id, status) values (p_event_id, p_user_id, 'attending')
  on conflict do nothing;
  -- The capacity trigger may have waitlisted the insert, or they were waitlisted already.
  update public.event_attendees set status = 'attending'
   where event_id = p_event_id and user_id = p_user_id and status is distinct from 'attending';
  -- Paid shows where it always has: the host's Paid pills on People, the player's own row.
  insert into public.event_payments (event_id, user_id) values (p_event_id, p_user_id) on conflict do nothing;
end;
$$;
revoke all on function public.admit_paid_player(uuid, uuid) from public, anon, authenticated;

create or replace function public.record_payment_matches(p_store_id uuid, p_matched jsonb, p_unmatched jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare m jsonb; marked integer := 0; h_event uuid; h_user uuid; h_released timestamptz; v_user uuid; v_event uuid; v_hold uuid;
begin
  for m in select * from jsonb_array_elements(coalesce(p_matched, '[]'::jsonb)) loop
    insert into public.payment_order_items (store_id, order_id, line_item_id, status, hold_id)
    values (p_store_id, m->>'orderId', m->>'lineItemId', 'matched', (m->>'holdId')::uuid)
    on conflict do nothing;
    if found then
      update public.event_payment_holds set paid_at = now(), order_id = m->>'orderId', line_item_id = m->>'lineItemId'
       where id = (m->>'holdId')::uuid and paid_at is null
       returning event_id, user_id, released_at into h_event, h_user, h_released;
      if found then
        marked := marked + 1;
        -- A player who pays always gets in, even after their time ran out and even if the game
        -- filled meanwhile (it goes one over; the capacity trigger runs on insert only).
        if h_released is not null then
          update public.event_payment_holds set released_at = null where id = (m->>'holdId')::uuid;
        end if;
        perform public.admit_paid_player(h_event, h_user);
      end if;
    end if;
  end loop;
  for m in select * from jsonb_array_elements(coalesce(p_unmatched, '[]'::jsonb)) loop
    insert into public.payment_order_items (store_id, order_id, order_number, line_item_id, email, amount_cents, product_id, status, reason)
    values (p_store_id, m->>'orderId', m->>'orderNumber', m->>'lineItemId', m->>'email', (m->>'amountCents')::int, m->>'productId', 'unmatched', m->>'reason')
    on conflict do nothing;
    -- Paid without joining in vteam: when the email is a vteam account and the product is one
    -- upcoming game, they're in. Otherwise it waits on the host's Not matched list.
    if found and m->>'reason' = 'no-hold' then
      select u.id into v_user from auth.users u where lower(u.email) = lower(trim(m->>'email')) limit 1;
      select case when count(*) = 1 then (array_agg(l.event_id))[1] end into v_event
        from public.event_payment_links l join public.events e on e.id = l.event_id
       where l.store_id = p_store_id and l.product_id = m->>'productId' and e.cancelled_at is null
         and e.event_date > now() - interval '12 hours';
      if v_user is not null and v_event is not null
         and not exists (select 1 from public.event_payment_holds where event_id = v_event and user_id = v_user and paid_at is not null) then
        insert into public.event_payment_holds (event_id, user_id, held_at, expires_at, paid_at, order_id, line_item_id)
        values (v_event, v_user, now(), now(), now(), m->>'orderId', m->>'lineItemId')
        on conflict (event_id, user_id) do update set paid_at = now(), released_at = null,
          order_id = excluded.order_id, line_item_id = excluded.line_item_id
        returning id into v_hold;
        update public.payment_order_items set status = 'matched', reason = null, hold_id = v_hold
         where store_id = p_store_id and order_id = m->>'orderId' and line_item_id = m->>'lineItemId';
        perform public.admit_paid_player(v_event, v_user);
        marked := marked + 1;
      end if;
    end if;
  end loop;
  update public.payment_stores set last_synced_at = now() where id = p_store_id;
  return marked;
end;
$$;
revoke all on function public.record_payment_matches(uuid, jsonb, jsonb) from public, anon, authenticated;

/** The host clears a payment nobody matched from their list (they sorted it out themselves). */
create or replace function public.dismiss_payment_item(p_store_id uuid, p_order_id text, p_line_item_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_use_payment_store(p_store_id) then
    raise exception 'not your store' using errcode = '42501';
  end if;
  update public.payment_order_items set status = 'dismissed'
   where store_id = p_store_id and order_id = p_order_id and line_item_id = p_line_item_id and status = 'unmatched';
end;
$$;
revoke all on function public.dismiss_payment_item(uuid, text, text) from public, anon;
grant execute on function public.dismiss_payment_item(uuid, text, text) to authenticated;

/**
 * What squarespace-sync has to do (service role only): each store with an unpaid hold (open, or
 * released in the last day, so a payment that arrives late still finds it), its linked products,
 * those holds with the player's emails, and the order items already recorded. `p_event_id`:
 * just that game's store ("Check again").
 */
create or replace function public.payment_sync_work(p_event_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with holds as (
    select h.*, l.store_id from public.event_payment_holds h
      join public.event_payment_links l on l.event_id = h.event_id
     where h.paid_at is null
       and (h.released_at is null or h.released_at > now() - interval '3 days')
       and (p_event_id is null or l.store_id = (select store_id from public.event_payment_links where event_id = p_event_id))
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'storeId', s.id,
    -- From the oldest unpaid hold, else from the last look (stores read for players who paid
    -- without joining in vteam).
    'since', coalesce((select min(held_at) from holds where store_id = s.id), s.last_synced_at, now() - interval '1 day'),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('eventId', l.event_id, 'productId', l.product_id, 'variantId', l.variant_id, 'priceCents', l.price_cents)), '[]'::jsonb)
                from public.event_payment_links l where l.store_id = s.id),
    'holds', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'eventId', h.event_id, 'heldAt', h.held_at, 'expiresAt', h.expires_at,
                'emails', to_jsonb(array_remove(array[(select u.email from auth.users u where u.id = h.user_id)::text, h.alt_email], null)))), '[]'::jsonb)
                from holds h where h.store_id = s.id),
    'used', (select coalesce(jsonb_agg(i.order_id || ':' || i.line_item_id), '[]'::jsonb)
               from public.payment_order_items i where i.store_id = s.id and i.created_at > now() - interval '7 days')
  )), '[]'::jsonb)
  from public.payment_stores s
  where exists (select 1 from holds where store_id = s.id)
     -- Every 10 minutes, any store with an upcoming linked game: someone may pay on Squarespace
     -- without tapping Join in vteam, and they get in too.
     or (p_event_id is null and coalesce(s.last_synced_at, '-infinity') < now() - interval '10 minutes'
         and exists (select 1 from public.event_payment_links l join public.events e on e.id = l.event_id
                      where l.store_id = s.id and e.cancelled_at is null and e.event_date > now() - interval '12 hours'))
$$;
revoke all on function public.payment_sync_work(uuid) from public, anon, authenticated;

/** Save a connected store's key in Vault (service role only: the connect function calls it). */
create or replace function public.save_payment_store(p_owner uuid, p_club uuid, p_name text, p_domain text, p_key text)
returns uuid
language plpgsql
security definer
set search_path = public, vault
as $$
declare v_secret uuid; v_id uuid;
begin
  v_secret := vault.create_secret(p_key, 'payment_store_' || gen_random_uuid()::text, 'Squarespace key for a vteam payment store');
  insert into public.payment_stores (owner_id, club_id, name, domain, key_secret_id)
  values (p_owner, p_club, p_name, p_domain, v_secret)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.save_payment_store(uuid, uuid, text, text, text) from public, anon, authenticated;

/** The decrypted key of a store (service role only). */
create or replace function public.payment_store_key(p_store_id uuid)
returns text
language sql
stable
security definer
set search_path = public, vault
as $$
  select d.decrypted_secret from public.payment_stores s
    join vault.decrypted_secrets d on d.id = s.key_secret_id
   where s.id = p_store_id
$$;
revoke all on function public.payment_store_key(uuid) from public, anon, authenticated;

/** Remove a store: its key leaves Vault; games linked to it go back to free. */
create or replace function public.remove_payment_store(p_store_id uuid)
returns void
language plpgsql
security definer
set search_path = public, vault
as $$
declare v_secret uuid;
begin
  select key_secret_id into v_secret from public.payment_stores
   where id = p_store_id and owner_id = auth.uid();
  if not found then raise exception 'not your store' using errcode = '42501'; end if;
  delete from public.payment_stores where id = p_store_id;
  if v_secret is not null then delete from vault.secrets where id = v_secret; end if;
end;
$$;
revoke all on function public.remove_payment_store(uuid) from public, anon;
grant execute on function public.remove_payment_store(uuid) to authenticated;

-- ── The timer's pass to the order check ─────────────────────────────────────
-- The database makes its own random secret (in Vault); the timer sends it and squarespace-sync
-- asks payment_cron_secret() (service role) to compare. No service key is stored anywhere.
-- The timer also needs the project's public URL as the Vault secret `project_url` (set by hand
-- once per project: select vault.create_secret('https://<ref>.supabase.co', 'project_url')).
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'payments_cron_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'payments_cron_secret', 'payment-holds → squarespace-sync');
  end if;
end
$$;

/** The timer's secret, for squarespace-sync to compare (service role only). */
create or replace function public.payment_cron_secret()
returns text
language sql
stable
security definer
set search_path = public, vault
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'payments_cron_secret'
$$;
revoke all on function public.payment_cron_secret() from public, anon, authenticated;

-- ── The timer ────────────────────────────────────────────────────────────────
-- Every minute: release unpaid holds. The order check (squarespace-sync) is called from the same
-- job only while some hold is open, so an idle vteam makes no calls to Squarespace.
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron not installed; schedule payment-holds manually';
    return;
  end if;
  perform cron.unschedule(jobid) from cron.job where jobname = 'payment-holds';
  perform cron.schedule('payment-holds', '* * * * *', $job$
    select public.release_expired_payment_holds();
    select public.remind_payment_holds();
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/squarespace-sync',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'payments_cron_secret')),
      body := '{}'::jsonb)
     where (exists (select 1 from public.event_payment_holds where paid_at is null and released_at is null)
            or exists (select 1 from public.payment_stores s where coalesce(s.last_synced_at, '-infinity') < now() - interval '10 minutes'
                       and exists (select 1 from public.event_payment_links l join public.events e on e.id = l.event_id
                                   where l.store_id = s.id and e.cancelled_at is null and e.event_date > now() - interval '12 hours')))
       and exists (select 1 from pg_extension where extname = 'pg_net')
       and (select count(*) from vault.decrypted_secrets where name in ('project_url', 'payments_cron_secret')) = 2;
  $job$);
end
$$;
