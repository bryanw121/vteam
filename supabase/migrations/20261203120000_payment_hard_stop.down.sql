-- Undo 20261203120000_payment_hard_stop: back to "a player who pays always gets in" and releasing without waiting for a read.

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

select public.unnote_migration('20261203120000_payment_hard_stop.sql');
