-- Undo 20261205220000_team_pass.sql: functions back to their previous bodies, team pass objects gone.
drop trigger if exists trg_event_attendees_team_spots on public.event_attendees;
drop function if exists public.release_team_spots_on_leave();
drop trigger if exists trg_event_guests_team_spots on public.event_guests;
drop function if exists public.guard_team_spots();
drop function if exists public.set_team_spot_name(uuid, text);
drop function if exists public.join_with_team_pass(uuid, text[]);
drop function if exists public.set_event_team_pass(uuid, uuid, text, text, text, text, integer, integer);

CREATE OR REPLACE FUNCTION public.admit_paid_player(p_event_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.release_expired_payment_holds()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.leave_paid_game(p_event_id uuid, p_choice text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  h record;
  l record;
  e record;
  v_amount integer;
  v_early boolean;
  v_order_number text;
  v_tournament boolean := public.event_is_tournament(p_event_id);
  next_up uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_choice not in ('credit', 'refund', 'none') then raise exception 'unknown choice' using errcode = '22023'; end if;
  select id, title, event_date, created_by, cancelled_at into e from public.events where id = p_event_id;
  if not found then raise exception 'no such game' using errcode = 'P0002'; end if;
  select store_id, price_cents into l from public.event_payment_links where event_id = p_event_id;
  select * into h from public.event_payment_holds where event_id = p_event_id and user_id = me and paid_at is not null for update;
  if not found or l.store_id is null then raise exception 'nothing paid for this game' using errcode = 'P0002'; end if;
  if e.event_date <= now() then raise exception 'the game has started' using errcode = '22023'; end if;

  v_amount := coalesce(h.paid_cents, l.price_cents);
  v_early := e.event_date - now() >= make_interval(hours => public.payment_refund_cutoff_hours());

  if p_choice = 'credit' then
    if v_tournament then raise exception 'tournament refunds go through the organizer' using errcode = '22023'; end if;
    if not v_early then raise exception 'too late for credit' using errcode = '22023'; end if;
    insert into public.payment_credits (user_id, store_id, spots, reason, event_id)
    values (me, l.store_id, 1, 'left_early', p_event_id);
  elsif p_choice = 'refund' then
    perform public.enforce_rate_limit('payrefund:' || me::text, 10, 86400);
    select order_number into v_order_number from public.payment_order_items
     where hold_id = h.id order by created_at limit 1;
    insert into public.payment_refund_requests (event_id, event_title, user_id, store_id, amount_cents, tournament, order_id, order_number, late)
    values (p_event_id, btrim(e.title), me, l.store_id, v_amount, v_tournament, h.order_id, v_order_number, not v_early and not v_tournament);
    insert into public.notifications (user_id, notification_type, title, body, data)
    values (e.created_by, 'refund_request', 'Refund request',
            coalesce((select nullif(btrim(first_name), '') from public.profiles where id = me), 'A player')
              || ' left ' || btrim(e.title) || ' and asked for their money back.',
            jsonb_build_object('event_id', p_event_id, 'deep_link', '/settings/payments'));
  end if;

  -- The spot is given up: no hold, no Paid pill, not on the roster. A rejoin pays again.
  delete from public.event_payment_holds where id = h.id;
  delete from public.event_payments where event_id = p_event_id and user_id = me;
  perform pg_advisory_xact_lock(hashtextextended('event_capacity:' || p_event_id::text, 0));
  delete from public.event_attendees where event_id = p_event_id and user_id = me;
  select a.user_id into next_up from public.event_attendees a
   where a.event_id = p_event_id and a.status = 'waitlisted'
   order by a.joined_at nulls last, a.user_id limit 1;
  if next_up is not null and e.cancelled_at is null then
    update public.event_attendees set status = 'attending' where event_id = p_event_id and user_id = next_up;
  end if;
  return case when p_choice = 'credit' then 1 else 0 end;
end;
$function$;

CREATE OR REPLACE FUNCTION public.settle_unplayable_payment(p_hold_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.payment_sync_work(p_event_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

drop index if exists public.event_guests_pass_hold_idx;
alter table public.event_guests drop column if exists pass_hold_id;
alter table public.event_payment_holds drop column if exists spots;
drop table if exists public.event_team_passes;

select public.unnote_migration('20261205220000_team_pass.sql');
