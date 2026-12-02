-- Undo 20261202210000_payment_refund_sync.sql.
drop function if exists public.record_payment_refunds(uuid, jsonb);
drop function if exists public.set_payment_store_refunds(uuid, boolean);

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

delete from public.payment_credits where reason = 'refunded';
alter table public.payment_credits drop constraint if exists payment_credits_reason_check;
alter table public.payment_credits add constraint payment_credits_reason_check
  check (reason in ('left_early', 'used', 'host_credit', 'cancelled', 'paid_after_leaving'));

alter table public.event_payments drop column if exists refunded_at;
drop index if exists public.payment_order_items_order_idx;
alter table public.payment_order_items drop column if exists refunded_cents, drop column if exists refunded_at,
  drop column if exists event_id, drop column if exists user_id;
alter table public.payment_stores drop column if exists refunds_checked_at, drop column if exists can_read_refunds;
