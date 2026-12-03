-- Pay to join: a game never goes over its limit (Dec 3 2026, Bryan: "there has to be a hard stop").
--
-- Before, "a player who pays always gets in": a payment that came through after the game filled
-- (paid after their 10 minutes ran out and the spot went to the waitlist, paid from the waitlist,
-- or bought straight on the host's site) put them in anyway, one over the limit. Now:
--   * admit_paid_player() takes the game's capacity lock and lets them in only if there is room.
--     A player already in (the normal case: they paid inside their 10 minutes) is never moved.
--   * When there is no room the payment is settled as 'game_full': a refund request goes to the
--     host (Settings -> Payments) and the player is told the host will refund them. Nobody is put
--     on the waitlist after paying.
--   * A hold is released only after the store's orders have been read at least once since it ran
--     out (last_synced_at), so an order placed in time but listed late on Squarespace never loses
--     its spot. If the store can't be read for 30 minutes, the hold is released anyway.

/**
 * A player who paid is in, if the game has room (#448; hard stop Dec 3 2026). Service-side only.
 * Already attending (they paid inside their hold): stays in. No room: the payment is settled as
 * 'game_full' (a refund request to the host), never a seat over the limit or a waitlist spot.
 */
create or replace function public.admit_paid_player(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_max integer; v_taken integer; v_hold uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('event_capacity:' || p_event_id::text, 0));
  if not exists (select 1 from public.event_attendees where event_id = p_event_id and user_id = p_user_id and status = 'attending') then
    select max_attendees into v_max from public.events where id = p_event_id;
    v_taken := (select count(*) from public.event_attendees a where a.event_id = p_event_id and a.status = 'attending')
             + (select count(*) from public.event_guests g where g.event_id = p_event_id and g.status = 'attending');
    if v_max is not null and v_taken >= v_max then
      select id into v_hold from public.event_payment_holds where event_id = p_event_id and user_id = p_user_id and paid_at is not null;
      if v_hold is not null then perform public.settle_unplayable_payment(v_hold, 'game_full'); end if;
      return;
    end if;
    insert into public.event_attendees (event_id, user_id, status) values (p_event_id, p_user_id, 'attending')
    on conflict do nothing;
    -- They were on the waitlist: there is room now, so in.
    update public.event_attendees set status = 'attending'
     where event_id = p_event_id and user_id = p_user_id and status is distinct from 'attending';
  end if;
  -- Paid shows where it always has: the host's Paid pills on People, the player's own row.
  insert into public.event_payments (event_id, user_id) values (p_event_id, p_user_id) on conflict do nothing;
end;
$$;
revoke all on function public.admit_paid_player(uuid, uuid) from public, anon, authenticated;

/**
 * A payment that can't be a seat: they left first, the game was cancelled, or it filled before the
 * payment came through ('game_full', Dec 3 2026). Open play after leaving or a cancellation earns an
 * open play credit; a tournament, or a full game, files a refund request for the host.
 */
create or replace function public.settle_unplayable_payment(p_hold_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare h record; e record; v_store uuid; v_price integer; v_tournament boolean; v_order_number text; v_amount integer; v_name text; v_refund boolean;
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
  v_refund := v_tournament or p_reason = 'game_full';
  v_name := coalesce((select nullif(btrim(first_name), '') from public.profiles where id = h.user_id), 'A player');

  if v_store is not null then
    if v_refund then
      select order_number into v_order_number from public.payment_order_items where hold_id = h.id order by created_at limit 1;
      insert into public.payment_refund_requests (event_id, event_title, user_id, store_id, amount_cents, tournament, order_id, order_number, late)
      values (h.event_id, btrim(e.title), h.user_id, v_store, v_amount, v_tournament, h.order_id, v_order_number, false);
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (e.created_by, 'refund_request', 'Refund request',
              v_name || case p_reason when 'cancelled' then ' paid for ' when 'game_full' then ' paid after it filled: ' else ' paid after leaving ' end
                || btrim(e.title) || case when p_reason = 'game_full' then '. Refund them on Squarespace.' else '.' end,
              jsonb_build_object('event_id', h.event_id, 'deep_link', '/settings/payments'));
    else
      insert into public.payment_credits (user_id, store_id, spots, reason, event_id)
      values (h.user_id, v_store, 1, p_reason, h.event_id);
    end if;
  end if;

  insert into public.notifications (user_id, notification_type, title, body, data)
  values (h.user_id, 'refund_resolved',
          case p_reason when 'cancelled' then btrim(e.title) || ' was cancelled'
                        when 'game_full' then btrim(e.title) || ' filled first'
                        else 'Your payment came through' end,
          case when p_reason = 'game_full' then 'Your payment came through after the last spot went. The host will refund you on Squarespace.'
               when v_tournament then 'The organizer will sort out your refund.'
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
 * released only once the store's orders have been read since it ran out (Dec 3 2026), so an order
 * placed in time but listed late is matched before the spot goes; after 30 minutes without a read
 * it goes anyway.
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
    select ph.id, ph.event_id, ph.user_id from public.event_payment_holds ph
     where ph.paid_at is null and ph.released_at is null and ph.expires_at < now() - interval '2 minutes'
       and (ph.expires_at < now() - interval '30 minutes'
            or exists (select 1 from public.event_payment_links l join public.payment_stores s on s.id = l.store_id
                        where l.event_id = ph.event_id and s.last_synced_at > ph.expires_at + interval '1 minute'))
     order by ph.expires_at
     for update of ph skip locked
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

select public.note_migration('20261203120000_payment_hard_stop.sql');
