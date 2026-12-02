-- Keep vteam and Squarespace in step (#454): the cases where a payment and a spot could drift apart.
--
--  1. A host removes a store, or connects the same site again with a new key: players' credits and
--     refund requests stay. Removing is soft (`removed_at`; the key is deleted and its games go
--     free as before); connecting the same site (owner, club, domain) again brings the row back
--     with the new key, so earlier credits work there again.
--  2. A player pays and leaves before the order is seen: the order no longer puts them back in a
--     game they left. They get an open play credit (a tournament: a refund request to the
--     organizer) and are told. Leaving with a spot still waiting for payment marks the hold
--     `left_at`; a hold that runs out is still "a player who pays always gets in".
--  3. A host cancels a paid game: every paid player gets an open play credit (a tournament: a
--     refund request to the organizer) and is told; waiting holds are released.
--  4. A waitlisted player with a credit who moves up: join_with_credit already pays a held spot,
--     and the pay sheet offers it (app).
--  5. Two taps on Join with credit: the second answers "attending" (it used to say "no credit"
--     once the first had spent the last one).

-- ── 1. Stores are removed softly and come back on reconnect ─────────────────
alter table public.payment_stores add column removed_at timestamptz;

create or replace function public.save_payment_store(p_owner uuid, p_club uuid, p_name text, p_domain text, p_key text)
returns uuid
language plpgsql
security definer
set search_path = public, vault
as $$
declare v_secret uuid; v_id uuid; v_old uuid;
begin
  v_secret := vault.create_secret(p_key, 'payment_store_' || gen_random_uuid()::text, 'Squarespace key for a vteam payment store');
  -- The same site for the same owner (and club): a new key for the store they had, so the
  -- credits, refund requests and order history on it carry on.
  select id, key_secret_id into v_id, v_old from public.payment_stores
   where owner_id = p_owner and club_id is not distinct from p_club
     and nullif(domain, '') is not null and lower(domain) = lower(nullif(p_domain, ''))
   order by removed_at nulls first, created_at
   limit 1
   for update;
  if v_id is not null then
    update public.payment_stores set key_secret_id = v_secret, name = p_name, removed_at = null where id = v_id;
    if v_old is not null then delete from vault.secrets where id = v_old; end if;
    return v_id;
  end if;
  insert into public.payment_stores (owner_id, club_id, name, domain, key_secret_id)
  values (p_owner, p_club, p_name, p_domain, v_secret)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.save_payment_store(uuid, uuid, text, text, text) from public, anon, authenticated;

create or replace function public.remove_payment_store(p_store_id uuid)
returns void
language plpgsql
security definer
set search_path = public, vault
as $$
declare v_secret uuid;
begin
  select key_secret_id into v_secret from public.payment_stores
   where id = p_store_id and owner_id = auth.uid() and removed_at is null;
  if not found then raise exception 'not your store' using errcode = '42501'; end if;
  -- Games paid there go back to free (as before); credits and refund requests stay.
  delete from public.event_payment_links where store_id = p_store_id;
  update public.payment_stores set removed_at = now(), key_secret_id = null where id = p_store_id;
  if v_secret is not null then delete from vault.secrets where id = v_secret; end if;
end;
$$;
revoke all on function public.remove_payment_store(uuid) from public, anon;
grant execute on function public.remove_payment_store(uuid) to authenticated;

-- A removed store links nothing new.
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
  if not public.can_use_payment_store(p_store_id)
     or exists (select 1 from public.payment_stores where id = p_store_id and removed_at is not null) then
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

-- ── Settling a paid spot that can't be played ────────────────────────────────
alter table public.payment_credits drop constraint if exists payment_credits_reason_check;
alter table public.payment_credits add constraint payment_credits_reason_check
  check (reason in ('left_early', 'used', 'host_credit', 'cancelled', 'paid_after_leaving'));

/**
 * A paid spot the player can't use (the game was cancelled, or they paid after leaving): an open
 * play credit, or for a tournament a refund request to the organizer. The player is told. The
 * hold is deleted, so a rejoin pays again. Server-side only.
 */
create or replace function public.settle_unplayable_payment(p_hold_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare h record; e record; v_store uuid; v_price integer; v_tournament boolean; v_order_number text; v_amount integer;
begin
  select * into h from public.event_payment_holds where id = p_hold_id and paid_at is not null for update;
  if not found then return; end if;
  select store_id, price_cents into v_store, v_price from public.event_payment_links where event_id = h.event_id;
  if v_store is null then
    -- The link went away (store removed): find the store from the order item, if any.
    select store_id into v_store from public.payment_order_items where hold_id = h.id limit 1;
  end if;
  select id, title, created_by into e from public.events where id = h.event_id;
  v_tournament := public.event_is_tournament(h.event_id);
  v_amount := coalesce(h.paid_cents, v_price, 0);

  if v_store is not null then
    if v_tournament then
      select order_number into v_order_number from public.payment_order_items where hold_id = h.id order by created_at limit 1;
      insert into public.payment_refund_requests (event_id, event_title, user_id, store_id, amount_cents, tournament, order_id, order_number, late)
      values (h.event_id, btrim(e.title), h.user_id, v_store, v_amount, true, h.order_id, v_order_number, false);
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (e.created_by, 'refund_request', 'Refund request',
              coalesce((select nullif(btrim(first_name), '') from public.profiles where id = h.user_id), 'A player')
                || case p_reason when 'cancelled' then ' paid for ' else ' paid after leaving ' end || btrim(e.title) || '.',
              jsonb_build_object('event_id', h.event_id, 'deep_link', '/settings/payments'));
    else
      insert into public.payment_credits (user_id, store_id, spots, reason, event_id)
      values (h.user_id, v_store, 1, p_reason, h.event_id);
    end if;
  end if;

  insert into public.notifications (user_id, notification_type, title, body, data)
  values (h.user_id, 'refund_resolved',
          case p_reason when 'cancelled' then btrim(e.title) || ' was cancelled' else 'Your payment came through' end,
          case when v_tournament then 'The organizer will sort out your refund.'
               when p_reason = 'cancelled' then 'You have an open play credit for your next game there.'
               else 'You had left ' || btrim(e.title) || ', so you have an open play credit for your next game there.' end,
          jsonb_build_object('event_id', h.event_id, 'deep_link', '/event/' || h.event_id::text));

  delete from public.event_payments where event_id = h.event_id and user_id = h.user_id;
  delete from public.event_payment_holds where id = h.id;
end;
$$;
revoke all on function public.settle_unplayable_payment(uuid, text) from public, anon, authenticated;

-- ── 2. Leaving while a payment is still on its way ───────────────────────────
alter table public.event_payment_holds add column left_at timestamptz;

/** A player who leaves (not a hold running out) with a spot still waiting for payment. */
create or replace function public.mark_payment_hold_left()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.event_payment_holds set left_at = now()
   where event_id = OLD.event_id and user_id = OLD.user_id
     and paid_at is null and released_at is null and left_at is null;
  return OLD;
end;
$$;
create trigger trg_event_attendees_payment_left
  after delete on public.event_attendees
  for each row execute function public.mark_payment_hold_left();

-- A matched order on a hold whose player left settles instead of putting them back in.
create or replace function public.record_payment_matches(p_store_id uuid, p_matched jsonb, p_unmatched jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare m jsonb; marked integer := 0; h_event uuid; h_user uuid; h_released timestamptz; h_left timestamptz; v_user uuid; v_event uuid; v_hold uuid;
begin
  for m in select * from jsonb_array_elements(coalesce(p_matched, '[]'::jsonb)) loop
    insert into public.payment_order_items (store_id, order_id, line_item_id, status, hold_id, amount_cents)
    values (p_store_id, m->>'orderId', m->>'lineItemId', 'matched', (m->>'holdId')::uuid, (m->>'amountCents')::int)
    on conflict do nothing;
    if found then
      update public.event_payment_holds set paid_at = now(), order_id = m->>'orderId', line_item_id = m->>'lineItemId',
             paid_cents = (m->>'amountCents')::int, paid_with = 'squarespace'
       where id = (m->>'holdId')::uuid and paid_at is null
       returning event_id, user_id, released_at, left_at into h_event, h_user, h_released, h_left;
      if found then
        marked := marked + 1;
        if h_left is not null
           and not exists (select 1 from public.event_attendees where event_id = h_event and user_id = h_user)
           or exists (select 1 from public.events where id = h_event and cancelled_at is not null) then
          -- They left (or the game was called off) before the payment came through.
          perform public.settle_unplayable_payment((m->>'holdId')::uuid, case when h_left is not null then 'paid_after_leaving' else 'cancelled' end);
        else
          -- A player who pays always gets in, even after their time ran out and even if the game
          -- filled meanwhile (it goes one over; the capacity trigger runs on insert only).
          if h_released is not null then
            update public.event_payment_holds set released_at = null where id = (m->>'holdId')::uuid;
          end if;
          perform public.admit_paid_player(h_event, h_user);
        end if;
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
        insert into public.event_payment_holds (event_id, user_id, held_at, expires_at, paid_at, order_id, line_item_id, paid_cents, paid_with)
        values (v_event, v_user, now(), now(), now(), m->>'orderId', m->>'lineItemId', (m->>'amountCents')::int, 'squarespace')
        on conflict (event_id, user_id) do update set paid_at = now(), released_at = null, left_at = null,
          order_id = excluded.order_id, line_item_id = excluded.line_item_id,
          paid_cents = excluded.paid_cents, paid_with = 'squarespace'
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

-- Joining again clears "left": the new hold is a fresh one.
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
    set held_at = now(), expires_at = now() + make_interval(mins => public.payment_hold_minutes()), released_at = null, left_at = null
    where public.event_payment_holds.paid_at is null;
  return NEW;
end;
$$;

-- ── A second tap on Join with credit answers "in" instead of "no credit" ──
/**
 * Join a Squarespace-paid open play game with a credit at its store: in at once, no checkout,
 * whatever the game costs now. Returns the status the caller got ('attending', or 'waitlisted'
 * when it filled: then no credit is spent). Tournaments don't take credit.
 */
create or replace function public.join_with_credit(p_event_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  l record;
  v_status text;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select store_id, price_cents into l from public.event_payment_links where event_id = p_event_id;
  if not found then raise exception 'this game is not paid on Squarespace' using errcode = 'P0002'; end if;
  if public.event_is_tournament(p_event_id) then raise exception 'no credit for this game' using errcode = '22023'; end if;
  -- Serialize this player's spending so two taps can't spend the same credit twice.
  perform pg_advisory_xact_lock(hashtextextended('payment_credit:' || me::text, 0));
  -- Already in and paid (a second tap, or paid on Squarespace meanwhile): nothing to spend.
  if exists (select 1 from public.event_payment_holds where event_id = p_event_id and user_id = me and paid_at is not null)
     and exists (select 1 from public.event_attendees where event_id = p_event_id and user_id = me and status = 'attending') then
    return 'attending';
  end if;
  if (select coalesce(sum(spots), 0) from public.payment_credits where user_id = me and store_id = l.store_id) < 1 then
    raise exception 'no credit for this game' using errcode = '22023';
  end if;

  insert into public.event_attendees (event_id, user_id) values (p_event_id, me) on conflict do nothing;
  select status into v_status from public.event_attendees where event_id = p_event_id and user_id = me;
  if v_status is distinct from 'attending' then return coalesce(v_status, 'none'); end if;
  if exists (select 1 from public.event_payment_holds where event_id = p_event_id and user_id = me and paid_at is not null) then
    return v_status;
  end if;

  insert into public.payment_credits (user_id, store_id, spots, reason, event_id)
  values (me, l.store_id, -1, 'used', p_event_id);
  -- paid_cents: what a money-back request on this spot would be worth today.
  insert into public.event_payment_holds (event_id, user_id, held_at, expires_at, paid_at, paid_cents, paid_with)
  values (p_event_id, me, now(), now(), now(), l.price_cents, 'credit')
  on conflict (event_id, user_id) do update set paid_at = now(), released_at = null,
    paid_cents = excluded.paid_cents, paid_with = 'credit';
  perform public.admit_paid_player(p_event_id, me);
  return 'attending';
end;
$$;
revoke all on function public.join_with_credit(uuid) from public, anon;
grant execute on function public.join_with_credit(uuid) to authenticated;

-- ── 3. A cancelled game settles every paid spot ──────────────────────────────
create or replace function public.settle_payments_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare h record;
begin
  if NEW.cancelled_at is null or OLD.cancelled_at is not null then return NEW; end if;
  for h in select id from public.event_payment_holds where event_id = NEW.id and paid_at is not null loop
    perform public.settle_unplayable_payment(h.id, 'cancelled');
  end loop;
  -- Nobody should pay for it now.
  update public.event_payment_holds set released_at = now()
   where event_id = NEW.id and paid_at is null and released_at is null;
  return NEW;
end;
$$;
create trigger trg_events_settle_payments_on_cancel
  after update of cancelled_at on public.events
  for each row execute function public.settle_payments_on_cancel();
