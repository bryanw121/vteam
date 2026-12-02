-- Refund credit for Squarespace-paid games (#454).
--
-- Squarespace has no refund API (refunds happen in the store's Orders screen), so:
--   * A player who leaves a paid game 24+ hours before it starts gets a credit for one spot of
--     that kind of game at that store (`payment_credits`, a ledger): an open play credit or a
--     tournament credit, the same split as points. A credit is a spot, not an amount, so a price
--     change never costs the player anything. Credit never expires and is spent only on games of
--     that kind paid through the same store, i.e. the same host or club.
--   * A player who wants their money back instead (or leaves later and asks) files a refund
--     request (`payment_refund_requests`); the host refunds in Squarespace and marks it, or gives
--     credit instead.
--   * Joining a game with a credit of its kind at its store is one call (`join_with_credit`).
-- The waitlist moves up when a paid player leaves, as when a hold runs out.

-- What a hold was paid with, and how much (a discount code can make it less than the price).
alter table public.event_payment_holds
  add column paid_cents integer check (paid_cents is null or paid_cents >= 0),
  add column paid_with text check (paid_with is null or paid_with in ('squarespace', 'credit'));

-- ── Credit ledger ────────────────────────────────────────────────────────────
create table public.payment_credits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  store_id uuid not null references public.payment_stores(id) on delete cascade,
  kind text not null check (kind in ('open_play', 'tournament')),
  -- +1 a spot given back, -1 a spot used.
  spots integer not null check (spots in (1, -1)),
  reason text not null check (reason in ('left_early', 'used', 'host_credit')),
  event_id uuid references public.events(id) on delete set null,
  created_at timestamptz not null default now()
);
create index payment_credits_user_store_idx on public.payment_credits (user_id, store_id, kind);
alter table public.payment_credits enable row level security;
revoke all on public.payment_credits from anon, authenticated;
grant select on public.payment_credits to authenticated;
-- A player sees their own credit; nobody writes it directly.
create policy payment_credits_read on public.payment_credits for select to authenticated using (user_id = auth.uid());

/** Which kind of credit a game takes: tournament when tagged Tournament, else open play (as points). */
create or replace function public.event_credit_kind(p_event_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case when exists (
    select 1 from public.event_tags et join public.tags t on t.id = et.tag_id
     where et.event_id = p_event_id and lower(t.name) = 'tournament'
  ) then 'tournament' else 'open_play' end
$$;
revoke all on function public.event_credit_kind(uuid) from public, anon;
grant execute on function public.event_credit_kind(uuid) to authenticated;

/** The caller's credits that this game takes (its store, its kind). */
create or replace function public.my_credit_for_event(p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(c.spots), 0)::int
    from public.payment_credits c
    join public.event_payment_links l on l.store_id = c.store_id and l.event_id = p_event_id
   where c.user_id = auth.uid() and c.kind = public.event_credit_kind(p_event_id)
$$;
revoke all on function public.my_credit_for_event(uuid) from public, anon;
grant execute on function public.my_credit_for_event(uuid) to authenticated;

/** Every store and kind where the caller has credits left, for their profile. */
create or replace function public.my_payment_credits()
returns table (store_id uuid, store_name text, kind text, spots integer)
language sql
stable
security definer
set search_path = public
as $$
  select c.store_id, s.name, c.kind, sum(c.spots)::int
    from public.payment_credits c join public.payment_stores s on s.id = c.store_id
   where c.user_id = auth.uid()
   group by c.store_id, s.name, c.kind
  having sum(c.spots) > 0
   order by s.name, c.kind
$$;
revoke all on function public.my_payment_credits() from public, anon;
grant execute on function public.my_payment_credits() to authenticated;

-- ── Refund requests ──────────────────────────────────────────────────────────
create table public.payment_refund_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete set null,
  event_title text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  store_id uuid not null references public.payment_stores(id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 0),
  -- The credit a host gives instead is one spot of this kind.
  kind text not null check (kind in ('open_play', 'tournament')),
  order_id text,
  order_number text,
  -- Left inside 24 hours: no refund is owed, the host decides.
  late boolean not null,
  status text not null default 'open' check (status in ('open', 'refunded', 'credited', 'declined')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id) on delete set null
);
create index payment_refund_requests_store_idx on public.payment_refund_requests (store_id, status);
alter table public.payment_refund_requests enable row level security;
revoke all on public.payment_refund_requests from anon, authenticated;
grant select on public.payment_refund_requests to authenticated;
create policy payment_refund_requests_read on public.payment_refund_requests for select to authenticated
  using (user_id = auth.uid() or public.can_use_payment_store(store_id));

/** 24 hours or more before the start: leaving earns credit. */
create or replace function public.payment_refund_cutoff_hours() returns integer language sql immutable as $$ select 24 $$;

/**
 * Leave a game the caller paid for through Squarespace (or with credit). p_choice:
 *   'credit'  what they paid comes back as credit at the store (24+ hours before only)
 *   'refund'  ask the host for their money back (any time; the host decides inside 24 hours)
 *   'none'    just leave
 * Their spot goes to the oldest waitlisted player. Returns the kind of credit given, or null.
 */
create or replace function public.leave_paid_game(p_event_id uuid, p_choice text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  h record;
  l record;
  e record;
  v_amount integer;
  v_early boolean;
  v_order_number text;
  v_kind text := public.event_credit_kind(p_event_id);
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
    if not v_early then raise exception 'too late for credit' using errcode = '22023'; end if;
    insert into public.payment_credits (user_id, store_id, kind, spots, reason, event_id)
    values (me, l.store_id, v_kind, 1, 'left_early', p_event_id);
  elsif p_choice = 'refund' then
    perform public.enforce_rate_limit('payrefund:' || me::text, 10, 86400);
    select order_number into v_order_number from public.payment_order_items
     where hold_id = h.id order by created_at limit 1;
    insert into public.payment_refund_requests (event_id, event_title, user_id, store_id, amount_cents, kind, order_id, order_number, late)
    values (p_event_id, btrim(e.title), me, l.store_id, v_amount, v_kind, h.order_id, v_order_number, not v_early);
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
  return case when p_choice = 'credit' then v_kind end;
end;
$$;
revoke all on function public.leave_paid_game(uuid, text) from public, anon;
grant execute on function public.leave_paid_game(uuid, text) to authenticated;

/**
 * Join a Squarespace-paid game with a credit of its kind at its store: in at once, no checkout,
 * whatever the game costs now. Returns the status the caller got ('attending', or 'waitlisted'
 * when it filled: then no credit is spent).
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
  v_kind text := public.event_credit_kind(p_event_id);
  v_status text;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select store_id, price_cents into l from public.event_payment_links where event_id = p_event_id;
  if not found then raise exception 'this game is not paid on Squarespace' using errcode = 'P0002'; end if;
  -- Serialize this player's spending so two taps can't spend the same credit twice.
  perform pg_advisory_xact_lock(hashtextextended('payment_credit:' || me::text, 0));
  if (select coalesce(sum(spots), 0) from public.payment_credits where user_id = me and store_id = l.store_id and kind = v_kind) < 1 then
    raise exception 'no credit for this game' using errcode = '22023';
  end if;

  insert into public.event_attendees (event_id, user_id) values (p_event_id, me) on conflict do nothing;
  select status into v_status from public.event_attendees where event_id = p_event_id and user_id = me;
  if v_status is distinct from 'attending' then return coalesce(v_status, 'none'); end if;
  if exists (select 1 from public.event_payment_holds where event_id = p_event_id and user_id = me and paid_at is not null) then
    return v_status;
  end if;

  insert into public.payment_credits (user_id, store_id, kind, spots, reason, event_id)
  values (me, l.store_id, v_kind, -1, 'used', p_event_id);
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

/**
 * The host answers a refund request: 'refunded' (they refunded it in Squarespace), 'credited'
 * (give credit at the store instead) or 'declined'. The player is told either way.
 */
create or replace function public.resolve_refund_request(p_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare r record; v_body text;
begin
  if p_action not in ('refunded', 'credited', 'declined') then raise exception 'unknown action' using errcode = '22023'; end if;
  select * into r from public.payment_refund_requests where id = p_id for update;
  if not found or not public.can_use_payment_store(r.store_id) then raise exception 'not your store' using errcode = '42501'; end if;
  if r.status <> 'open' then raise exception 'already answered' using errcode = '22023'; end if;
  update public.payment_refund_requests set status = p_action, resolved_at = now(), resolved_by = auth.uid() where id = p_id;
  if p_action = 'credited' then
    insert into public.payment_credits (user_id, store_id, kind, spots, reason, event_id)
    values (r.user_id, r.store_id, r.kind, 1, 'host_credit', r.event_id);
  end if;
  v_body := case p_action
    when 'refunded' then r.event_title || ': refunded to how you paid on Squarespace.'
    when 'credited' then r.event_title || ': you have ' || case r.kind when 'tournament' then 'a tournament' else 'an open play' end || ' credit for your next game there.'
    else r.event_title || ': the host didn''t refund this one.' end;
  insert into public.notifications (user_id, notification_type, title, body, data)
  values (r.user_id, 'refund_resolved',
          case p_action when 'declined' then 'No refund' else 'Refund sorted' end, v_body,
          jsonb_build_object('event_id', r.event_id, 'deep_link', case when r.event_id is null then '/profile' else '/event/' || r.event_id::text end));
end;
$$;
revoke all on function public.resolve_refund_request(uuid, text) from public, anon;
grant execute on function public.resolve_refund_request(uuid, text) to authenticated;

-- Matched order items now carry what was paid (squarespace-sync sends amountCents).
create or replace function public.record_payment_matches(p_store_id uuid, p_matched jsonb, p_unmatched jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare m jsonb; marked integer := 0; h_event uuid; h_user uuid; h_released timestamptz; v_user uuid; v_event uuid; v_hold uuid;
begin
  for m in select * from jsonb_array_elements(coalesce(p_matched, '[]'::jsonb)) loop
    insert into public.payment_order_items (store_id, order_id, line_item_id, status, hold_id, amount_cents)
    values (p_store_id, m->>'orderId', m->>'lineItemId', 'matched', (m->>'holdId')::uuid, (m->>'amountCents')::int)
    on conflict do nothing;
    if found then
      update public.event_payment_holds set paid_at = now(), order_id = m->>'orderId', line_item_id = m->>'lineItemId',
             paid_cents = (m->>'amountCents')::int, paid_with = 'squarespace'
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
        insert into public.event_payment_holds (event_id, user_id, held_at, expires_at, paid_at, order_id, line_item_id, paid_cents, paid_with)
        values (v_event, v_user, now(), now(), now(), m->>'orderId', m->>'lineItemId', (m->>'amountCents')::int, 'squarespace')
        on conflict (event_id, user_id) do update set paid_at = now(), released_at = null,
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

-- The new notification types (same list as 20261201090000, plus refund_request and refund_resolved).
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved'
  ])
);
