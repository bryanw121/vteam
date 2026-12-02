-- Refunds made in Squarespace reach vteam (#454).
--
-- A host who refunds on Squarespace (Orders, Refund) and doesn't tap Refunded in vteam: when the
-- store's key can read Transactions (optional; asked for when connecting), squarespace-sync reads
-- refunds on each check and `record_payment_refunds()` acts on orders vteam matched:
--   * an open refund request for the order closes as Refunded, and the player is told;
--   * a player who already got an open play credit for that game gets their money instead: the
--     credit is taken back (when they still have it);
--   * a player still in the game stays in, and People shows Refunded (`event_payments.refunded_at`).
-- Squarespace only reports refunds made through Squarespace (not ones made in Stripe or PayPal).

alter table public.payment_stores
  add column can_read_refunds boolean not null default false,
  add column refunds_checked_at timestamptz;

-- Who and which game an order paid for, kept after the hold is gone (left, cancelled, settled).
alter table public.payment_order_items
  add column user_id uuid references public.profiles(id) on delete set null,
  add column event_id uuid references public.events(id) on delete set null,
  add column refunded_at timestamptz,
  add column refunded_cents integer check (refunded_cents is null or refunded_cents >= 0);
create index payment_order_items_order_idx on public.payment_order_items (store_id, order_id);

alter table public.event_payments add column refunded_at timestamptz;

alter table public.payment_credits drop constraint if exists payment_credits_reason_check;
alter table public.payment_credits add constraint payment_credits_reason_check
  check (reason in ('left_early', 'used', 'host_credit', 'cancelled', 'paid_after_leaving', 'refunded'));

/** The connect function tells whether the key can read Transactions. Service-side only. */
create or replace function public.set_payment_store_refunds(p_store_id uuid, p_can_read boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update public.payment_stores set can_read_refunds = p_can_read where id = p_store_id
$$;
revoke all on function public.set_payment_store_refunds(uuid, boolean) from public, anon, authenticated;

-- Matched order items now remember the player and the game.
create or replace function public.record_payment_matches(p_store_id uuid, p_matched jsonb, p_unmatched jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare m jsonb; marked integer := 0; h_event uuid; h_user uuid; h_released timestamptz; h_left timestamptz; v_user uuid; v_event uuid; v_hold uuid;
begin
  for m in select * from jsonb_array_elements(coalesce(p_matched, '[]'::jsonb)) loop
    insert into public.payment_order_items (store_id, order_id, line_item_id, status, hold_id, amount_cents, user_id, event_id)
    select p_store_id, m->>'orderId', m->>'lineItemId', 'matched', h.id, (m->>'amountCents')::int, h.user_id, h.event_id
      from public.event_payment_holds h where h.id = (m->>'holdId')::uuid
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
        update public.payment_order_items set status = 'matched', reason = null, hold_id = v_hold, user_id = v_user, event_id = v_event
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

-- Stores that can see refunds are looked at for them; removed stores are skipped.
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
               from public.payment_order_items i where i.store_id = s.id and i.created_at > now() - interval '7 days'),
    -- Refunds made in Squarespace (#454), when the key can read Transactions: from the last look.
    'refundsSince', case when s.can_read_refunds then coalesce(s.refunds_checked_at, now() - interval '3 days') end
  )), '[]'::jsonb)
  from public.payment_stores s
  where s.removed_at is null and (exists (select 1 from holds where store_id = s.id)
     -- Every 10 minutes, any store with an upcoming linked game: someone may pay on Squarespace
     -- without tapping Join in vteam, and they get in too.
     or (p_event_id is null and coalesce(s.last_synced_at, '-infinity') < now() - interval '10 minutes'
         and exists (select 1 from public.event_payment_links l join public.events e on e.id = l.event_id
                      where l.store_id = s.id and e.cancelled_at is null and e.event_date > now() - interval '12 hours'))
     -- Every 10 minutes, a store that can see refunds and has orders vteam matched in the last 60 days.
     or (p_event_id is null and s.can_read_refunds and coalesce(s.refunds_checked_at, '-infinity') < now() - interval '10 minutes'
         and exists (select 1 from public.payment_order_items i where i.store_id = s.id and i.user_id is not null and i.created_at > now() - interval '60 days')))
$$;
revoke all on function public.payment_sync_work(uuid) from public, anon, authenticated;

/**
 * Refunds squarespace-sync found (service role only): p_refunds is [{orderId, refundedCents}].
 * Each order item vteam matched is handled once. Returns how many it acted on.
 */
create or replace function public.record_payment_refunds(p_store_id uuid, p_refunds jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare r jsonb; i record; e record; n integer := 0; v_req uuid; v_credit integer;
begin
  for r in select * from jsonb_array_elements(coalesce(p_refunds, '[]'::jsonb)) loop
    for i in
      update public.payment_order_items
         set refunded_at = now(), refunded_cents = greatest(0, (r->>'refundedCents')::int)
       where store_id = p_store_id and order_id = r->>'orderId' and refunded_at is null
         and user_id is not null and coalesce((r->>'refundedCents')::int, 0) > 0
      returning user_id, event_id, order_id
    loop
      n := n + 1;
      select id, title into e from public.events where id = i.event_id;

      -- 1. Their refund request closes.
      update public.payment_refund_requests set status = 'refunded', resolved_at = now()
       where store_id = p_store_id and user_id = i.user_id and status = 'open'
         and (order_id = i.order_id or (order_id is null and event_id = i.event_id))
      returning id into v_req;
      if v_req is not null then
        insert into public.notifications (user_id, notification_type, title, body, data)
        values (i.user_id, 'refund_resolved', 'Refund sorted',
                coalesce(btrim(e.title), 'Your game') || ': refunded to how you paid on Squarespace.',
                jsonb_build_object('event_id', i.event_id, 'deep_link', case when i.event_id is null then '/profile' else '/event/' || i.event_id::text end));
        continue;
      end if;

      -- 2. They already got a credit for this game: money instead, so the credit goes (if still there).
      if exists (select 1 from public.payment_credits
                  where user_id = i.user_id and store_id = p_store_id and event_id is not distinct from i.event_id
                    and reason in ('left_early', 'paid_after_leaving', 'cancelled', 'host_credit'))
         and not exists (select 1 from public.payment_credits
                  where user_id = i.user_id and store_id = p_store_id and event_id is not distinct from i.event_id and reason = 'refunded') then
        perform pg_advisory_xact_lock(hashtextextended('payment_credit:' || i.user_id::text, 0));
        select coalesce(sum(spots), 0) into v_credit from public.payment_credits where user_id = i.user_id and store_id = p_store_id;
        if v_credit >= 1 then
          insert into public.payment_credits (user_id, store_id, spots, reason, event_id)
          values (i.user_id, p_store_id, -1, 'refunded', i.event_id);
        end if;
        insert into public.notifications (user_id, notification_type, title, body, data)
        values (i.user_id, 'refund_resolved', 'Refund sorted',
                coalesce(btrim(e.title), 'Your game') || ': refunded to how you paid'
                  || case when v_credit >= 1 then ', so the open play credit for it is gone.' else '.' end,
                jsonb_build_object('event_id', i.event_id, 'deep_link', '/settings/payments'));
        continue;
      end if;

      -- 3. Still in the game: they stay in; People shows Refunded.
      update public.event_payments set refunded_at = now()
       where event_id = i.event_id and user_id = i.user_id and refunded_at is null;
      if found then
        insert into public.notifications (user_id, notification_type, title, body, data)
        values (i.user_id, 'refund_resolved', 'Refunded',
                coalesce(btrim(e.title), 'Your game') || ': the host refunded you. You''re still in.',
                jsonb_build_object('event_id', i.event_id, 'deep_link', '/event/' || i.event_id::text));
      end if;
    end loop;
  end loop;
  update public.payment_stores set refunds_checked_at = now() where id = p_store_id;
  return n;
end;
$$;
revoke all on function public.record_payment_refunds(uuid, jsonb) from public, anon, authenticated;
