-- Team passes on paid games (Dec 5 2026, flow B of "Paying for plus ones").
--
-- A host who sells an Individual pass and a Team pass on Squarespace links both to a game. The
-- Individual pass is the game's event_payment_links row, as before. The Team pass is one row here:
-- its product and how many spots it covers. A player who picks it holds all those spots at once
-- (their own row plus one +1 row per teammate, `event_guests.pass_hold_id`), pays once, and can
-- rename or clear any teammate spot until the game starts. The spots stay theirs until they leave.
--
-- Rules kept from the Individual pass: a game never goes over its limit (a team pass needs every
-- spot free, and a late payment that no longer fits is refunded); nobody pays and then lands on the
-- waitlist; unpaid spots are released when the 10-minute hold runs out. Leaving works as for one
-- spot (Bryan, Dec 5 2026): 24+ hours out, open play credits for every spot or money back; inside
-- 24 hours, just leave or ask the host. A cancelled game gives a credit per spot.

-- ── The Team pass a game offers ─────────────────────────────────────────────────────────────────
create table public.event_team_passes (
  event_id uuid primary key references public.events(id) on delete cascade,
  store_id uuid not null references public.payment_stores(id) on delete cascade,
  product_id text not null,
  variant_id text,
  product_url text not null,
  product_title text not null,
  price_cents integer not null check (price_cents > 0),
  spots integer not null check (spots between 2 and 24),
  updated_at timestamptz not null default now()
);

alter table public.event_team_passes enable row level security;
-- Anyone who can see the game sees what it costs (guests too, like event_payment_links).
create policy event_team_passes_read on public.event_team_passes for select to anon, authenticated using (true);
revoke insert, update, delete on public.event_team_passes from anon, authenticated;
grant select on public.event_team_passes to anon, authenticated;

-- ── How many spots a hold covers, and which +1 rows are a team's spots ──────────────────────────
alter table public.event_payment_holds add column spots integer not null default 1 check (spots >= 1);
alter table public.event_guests add column pass_hold_id uuid references public.event_payment_holds(id) on delete cascade;
create index event_guests_pass_hold_idx on public.event_guests (pass_hold_id) where pass_hold_id is not null;

-- ── Host: link or unlink the Team pass ──────────────────────────────────────────────────────────
create or replace function public.set_event_team_pass(
  p_event_id uuid, p_store_id uuid, p_product_id text, p_variant_id text,
  p_product_url text, p_product_title text, p_price_cents integer, p_spots integer
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.is_event_host_or_cohost(p_event_id) then
    raise exception 'only the host can set how players pay' using errcode = '42501';
  end if;
  if p_store_id is null then
    delete from public.event_team_passes where event_id = p_event_id;
    return;
  end if;
  -- A Team pass sits beside the game's Individual pass, on the same store.
  if not exists (select 1 from public.event_payment_links where event_id = p_event_id and store_id = p_store_id) then
    raise exception 'link the individual pass from this store first' using errcode = '22023';
  end if;
  if not public.can_use_payment_store(p_store_id)
     or exists (select 1 from public.payment_stores where id = p_store_id and removed_at is not null) then
    raise exception 'not your store' using errcode = '42501';
  end if;
  if p_spots is null or p_spots not between 2 and 24 then
    raise exception 'a team pass covers 2 to 24 spots' using errcode = '22023';
  end if;
  if p_price_cents is null or p_price_cents <= 0 then
    raise exception 'a team pass needs a price' using errcode = '22023';
  end if;
  if exists (select 1 from public.event_payment_links where event_id = p_event_id and product_id = p_product_id
                and coalesce(variant_id, '') = coalesce(nullif(p_variant_id, ''), '')) then
    raise exception 'the team pass must be a different product' using errcode = '22023';
  end if;
  insert into public.event_team_passes (event_id, store_id, product_id, variant_id, product_url, product_title, price_cents, spots, updated_at)
  values (p_event_id, p_store_id, p_product_id, nullif(p_variant_id, ''), p_product_url, p_product_title, p_price_cents, p_spots, now())
  on conflict (event_id) do update set
    store_id = excluded.store_id, product_id = excluded.product_id, variant_id = excluded.variant_id,
    product_url = excluded.product_url, product_title = excluded.product_title,
    price_cents = excluded.price_cents, spots = excluded.spots, updated_at = now();
end;
$$;
revoke all on function public.set_event_team_pass(uuid, uuid, text, text, text, text, integer, integer) from public, anon;
grant execute on function public.set_event_team_pass(uuid, uuid, text, text, text, text, integer, integer) to authenticated;

-- ── Player: hold every spot of a Team pass at once ──────────────────────────────────────────────
create or replace function public.join_with_team_pass(p_event_id uuid, p_names text[] default '{}')
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  me uuid := auth.uid();
  p record;
  e record;
  v_taken integer;
  v_hold uuid;
  i integer;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into p from public.event_team_passes where event_id = p_event_id;
  if not found then raise exception 'this game has no team pass' using errcode = 'P0002'; end if;
  select id, created_by, event_date, cancelled_at, max_attendees, requires_approval into e from public.events where id = p_event_id;
  if e.cancelled_at is not null then raise exception 'the game was cancelled' using errcode = '22023'; end if;
  if e.event_date <= now() then raise exception 'the game has started' using errcode = '22023'; end if;
  if e.requires_approval then raise exception 'this game needs the host''s approval' using errcode = '22023'; end if;
  if e.created_by = me or exists (select 1 from public.event_cohosts where event_id = p_event_id and user_id = me) then
    raise exception 'hosts don''t pay for their own game' using errcode = '22023';
  end if;
  perform public.enforce_rate_limit('teampass:' || me::text, 20, 3600);

  perform pg_advisory_xact_lock(hashtextextended('event_capacity:' || p_event_id::text, 0));
  if exists (select 1 from public.event_attendees where event_id = p_event_id and user_id = me and status = 'attending') then
    raise exception 'you''re already in this game' using errcode = '22023';
  end if;
  -- A waitlist place gives way to the team (they're taking spots that are free right now).
  delete from public.event_attendees where event_id = p_event_id and user_id = me and status <> 'attending';
  v_taken := (select count(*) from public.event_attendees a where a.event_id = p_event_id and a.status = 'attending')
           + (select count(*) from public.event_guests g where g.event_id = p_event_id and g.status = 'attending');
  if e.max_attendees is not null and e.max_attendees - v_taken < p.spots then
    raise exception 'not enough spots left for a team pass' using errcode = '22023';
  end if;

  -- Their own spot: the payment hold trigger starts the 10-minute hold, as for anyone joining.
  insert into public.event_attendees (event_id, user_id, status) values (p_event_id, me, 'attending');
  update public.event_payment_holds set spots = p.spots
   where event_id = p_event_id and user_id = me and paid_at is null
   returning id into v_hold;
  if v_hold is null then raise exception 'could not hold the spots' using errcode = 'P0001'; end if;
  -- Their teammates' spots, named now or later.
  for i in 1 .. p.spots - 1 loop
    insert into public.event_guests (event_id, added_by, first_name, last_name, status, pass_hold_id)
    values (p_event_id, me, coalesce(nullif(btrim(left(p_names[i], 40)), ''), 'Open spot'), '', 'attending', v_hold);
  end loop;
  return p.spots;
end;
$$;
revoke all on function public.join_with_team_pass(uuid, text[]) from public, anon;
grant execute on function public.join_with_team_pass(uuid, text[]) to authenticated;

-- ── Player: name, rename or clear a teammate spot (before or after paying, until the start) ────
create or replace function public.set_team_spot_name(p_guest_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  me uuid := auth.uid();
  v_event uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select g.event_id into v_event
    from public.event_guests g join public.event_payment_holds h on h.id = g.pass_hold_id
   where g.id = p_guest_id and h.user_id = me;
  if v_event is null then raise exception 'not your team spot' using errcode = '42501'; end if;
  if exists (select 1 from public.events where id = v_event and (event_date <= now() or cancelled_at is not null)) then
    raise exception 'the game has started' using errcode = '22023';
  end if;
  perform public.enforce_rate_limit('teamspot:' || me::text, 120, 3600);
  update public.event_guests
     set first_name = coalesce(nullif(btrim(left(p_name, 40)), ''), 'Open spot'), last_name = ''
   where id = p_guest_id;
end;
$$;
revoke all on function public.set_team_spot_name(uuid, text) from public, anon;
grant execute on function public.set_team_spot_name(uuid, text) to authenticated;

-- ── A team's spots can't be removed or moved by hand: they go with the pass ─────────────────────
create or replace function public.guard_team_spots()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  -- Runs as the caller (security invoker), so current_user tells a player from server-side
  -- writers (definer functions, cascades, the service role), which are trusted.
  if OLD.pass_hold_id is null or current_user not in ('authenticated', 'anon') then
    return case when TG_OP = 'DELETE' then OLD else NEW end;
  end if;
  if TG_OP = 'DELETE'
     or (NEW.event_id, NEW.added_by, NEW.first_name, NEW.last_name, NEW.status, NEW.pass_hold_id)
        is distinct from (OLD.event_id, OLD.added_by, OLD.first_name, OLD.last_name, OLD.status, OLD.pass_hold_id) then
    raise exception 'this spot is part of a team pass' using errcode = '42501';
  end if;
  return NEW;   -- team assignment (team_number, team_pinned) stays the host's to change
end;
$$;
create trigger trg_event_guests_team_spots
  before update or delete on public.event_guests
  for each row execute function public.guard_team_spots();

-- An unpaid team hold given up (Give up spots) takes its teammate spots with it.
create or replace function public.release_team_spots_on_leave()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  delete from public.event_guests g
   using public.event_payment_holds h
   where g.pass_hold_id = h.id and h.event_id = OLD.event_id and h.user_id = OLD.user_id and h.paid_at is null;
  return OLD;
end;
$$;
create trigger trg_event_attendees_team_spots
  after delete on public.event_attendees
  for each row execute function public.release_team_spots_on_leave();

-- ── A payment seats the whole team, or none of it ───────────────────────────────────────────────
create or replace function public.admit_paid_player(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_max integer; v_taken integer; v_hold uuid; v_spots integer; i integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('event_capacity:' || p_event_id::text, 0));
  select id, spots into v_hold, v_spots from public.event_payment_holds where event_id = p_event_id and user_id = p_user_id and paid_at is not null;
  v_spots := coalesce(v_spots, 1);
  if not exists (select 1 from public.event_attendees where event_id = p_event_id and user_id = p_user_id and status = 'attending') then
    select max_attendees into v_max from public.events where id = p_event_id;
    v_taken := (select count(*) from public.event_attendees a where a.event_id = p_event_id and a.status = 'attending')
             + (select count(*) from public.event_guests g where g.event_id = p_event_id and g.status = 'attending');
    if v_max is not null and v_taken + v_spots > v_max then
      if v_hold is not null then perform public.settle_unplayable_payment(v_hold, 'game_full'); end if;
      return;
    end if;
    insert into public.event_attendees (event_id, user_id, status) values (p_event_id, p_user_id, 'attending')
    on conflict do nothing;
    -- They were on the waitlist: there is room now, so in.
    update public.event_attendees set status = 'attending'
     where event_id = p_event_id and user_id = p_user_id and status is distinct from 'attending';
    -- A team pass paid after its hold ran out: its teammate spots come back, open to name.
    if v_hold is not null and v_spots > 1 then
      for i in (select count(*) + 1 from public.event_guests where pass_hold_id = v_hold) .. v_spots - 1 loop
        insert into public.event_guests (event_id, added_by, first_name, last_name, status, pass_hold_id)
        values (p_event_id, p_user_id, 'Open spot', '', 'attending', v_hold);
      end loop;
    end if;
  end if;
  -- Paid shows where it always has: the host's Paid pills on People, the player's own row.
  insert into public.event_payments (event_id, user_id) values (p_event_id, p_user_id) on conflict do nothing;
end;
$$;

-- ── Time ran out: every spot of the hold goes, and as many waitlisted players move up ──────────
create or replace function public.release_expired_payment_holds()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  h record;
  released integer := 0;
  next_up uuid;
  i integer;
begin
  for h in
    select ph.id, ph.event_id, ph.user_id, ph.spots from public.event_payment_holds ph
     where ph.paid_at is null and ph.released_at is null and ph.expires_at < now() - interval '2 minutes'
       and (ph.expires_at < now() - interval '30 minutes'
            or exists (select 1 from public.event_payment_links l join public.payment_stores s on s.id = l.store_id
                        where l.event_id = ph.event_id and s.last_synced_at > ph.expires_at + interval '1 minute'))
     order by ph.expires_at
     for update of ph skip locked
  loop
    update public.event_payment_holds set released_at = now() where id = h.id;
    delete from public.event_guests where pass_hold_id = h.id;
    delete from public.event_attendees where event_id = h.event_id and user_id = h.user_id and status = 'attending';
    if found then
      released := released + 1;
      insert into public.notifications (user_id, notification_type, title, body, data)
      select h.user_id, 'payment_hold', 'Time ran out to pay',
             btrim(e.title) || ': join again to pay and play.',
             jsonb_build_object('event_id', h.event_id, 'deep_link', '/event/' || h.event_id::text)
        from public.events e where e.id = h.event_id;
      perform pg_advisory_xact_lock(hashtextextended('event_capacity:' || h.event_id::text, 0));
      for i in 1 .. greatest(h.spots, 1) loop
        next_up := null;
        select a.user_id into next_up from public.event_attendees a
         where a.event_id = h.event_id and a.status = 'waitlisted'
         order by a.joined_at nulls last, a.user_id limit 1;
        exit when next_up is null;
        update public.event_attendees set status = 'attending' where event_id = h.event_id and user_id = next_up;
      end loop;
    end if;
  end loop;
  return released;
end;
$$;

-- ── Leaving a team pass: the same choices as one spot, a credit for every spot; spots open up ──
create or replace function public.leave_paid_game(p_event_id uuid, p_choice text)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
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
  i integer;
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
    -- A team pass leaves a credit for every spot it paid for (the ledger is one row per spot).
    insert into public.payment_credits (user_id, store_id, spots, reason, event_id)
    select me, l.store_id, 1, 'left_early', p_event_id from generate_series(1, greatest(h.spots, 1));
  elsif p_choice = 'refund' then
    perform public.enforce_rate_limit('payrefund:' || me::text, 10, 86400);
    select order_number into v_order_number from public.payment_order_items
     where hold_id = h.id order by created_at limit 1;
    insert into public.payment_refund_requests (event_id, event_title, user_id, store_id, amount_cents, tournament, order_id, order_number, late)
    values (p_event_id, btrim(e.title), me, l.store_id, v_amount, v_tournament, h.order_id, v_order_number, not v_early and not v_tournament);
    insert into public.notifications (user_id, notification_type, title, body, data)
    values (e.created_by, 'refund_request', 'Refund request',
            coalesce((select nullif(btrim(first_name), '') from public.profiles where id = me), 'A player')
              || ' left ' || btrim(e.title) || case when h.spots > 1 then ' (a team pass, ' || h.spots || ' spots)' else '' end
              || ' and asked for their money back.',
            jsonb_build_object('event_id', p_event_id, 'deep_link', '/settings/payments'));
  end if;

  -- The spots are given up: no hold (its teammate spots go with it), no Paid pill, not on the
  -- roster. A rejoin pays again.
  delete from public.event_payment_holds where id = h.id;
  delete from public.event_payments where event_id = p_event_id and user_id = me;
  perform pg_advisory_xact_lock(hashtextextended('event_capacity:' || p_event_id::text, 0));
  delete from public.event_attendees where event_id = p_event_id and user_id = me;
  if e.cancelled_at is null then
    for i in 1 .. greatest(h.spots, 1) loop
      next_up := null;
      select a.user_id into next_up from public.event_attendees a
       where a.event_id = p_event_id and a.status = 'waitlisted'
       order by a.joined_at nulls last, a.user_id limit 1;
      exit when next_up is null;
      update public.event_attendees set status = 'attending' where event_id = p_event_id and user_id = next_up;
    end loop;
  end if;
  return case when p_choice = 'credit' then greatest(h.spots, 1) else 0 end;
end;
$$;

-- ── A payment that can't be played: a team pass settles like one spot, a credit per spot ──────
create or replace function public.settle_unplayable_payment(p_hold_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path to 'public'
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
                || btrim(e.title) || case when h.spots > 1 then ' (a team pass, ' || h.spots || ' spots)' else '' end
                || case when p_reason = 'game_full' then '. Refund them on Squarespace.' else '.' end,
              jsonb_build_object('event_id', h.event_id, 'deep_link', '/settings/payments'));
    else
      insert into public.payment_credits (user_id, store_id, spots, reason, event_id)
      select h.user_id, v_store, 1, p_reason, h.event_id from generate_series(1, greatest(h.spots, 1));
    end if;
  end if;

  insert into public.notifications (user_id, notification_type, title, body, data)
  values (h.user_id, 'refund_resolved',
          case p_reason when 'cancelled' then btrim(e.title) || ' was cancelled'
                        when 'game_full' then btrim(e.title) || ' filled first'
                        else 'Your payment came through' end,
          case when p_reason = 'game_full' then
                 case when h.spots > 1 then 'Your payment came through after the game no longer had room for your team. The host will refund you on Squarespace.'
                      else 'Your payment came through after the last spot went. The host will refund you on Squarespace.' end
               when v_tournament then 'The organizer will sort out your refund.'
               when h.spots > 1 and p_reason = 'cancelled' then 'You have ' || h.spots || ' open play credits for your next games there.'
               when h.spots > 1 then 'You had left ' || btrim(e.title) || ', so you have ' || h.spots || ' open play credits for your next games there.'
               when p_reason = 'cancelled' then 'You have an open play credit for your next game there.'
               else 'You had left ' || btrim(e.title) || ', so you have an open play credit for your next game there.' end,
          jsonb_build_object('event_id', h.event_id, 'deep_link', '/event/' || h.event_id::text));

  delete from public.event_payments where event_id = h.event_id and user_id = h.user_id;
  delete from public.event_payment_holds where id = h.id;
end;
$$;

-- ── squarespace-sync: team pass products are matched to team holds only ────────────────────────
create or replace function public.payment_sync_work(p_event_id uuid default null)
returns jsonb
language sql
stable security definer
set search_path to 'public'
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
    -- spots 1: the game's Individual pass; more: its Team pass, which pays for a team hold only.
    'links', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
                select jsonb_build_object('eventId', l.event_id, 'productId', l.product_id, 'variantId', l.variant_id, 'priceCents', l.price_cents, 'spots', 1) x
                  from public.event_payment_links l where l.store_id = s.id
                union all
                select jsonb_build_object('eventId', t.event_id, 'productId', t.product_id, 'variantId', t.variant_id, 'priceCents', t.price_cents, 'spots', t.spots)
                  from public.event_team_passes t where t.store_id = s.id) links),
    'holds', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'eventId', h.event_id, 'heldAt', h.held_at, 'expiresAt', h.expires_at, 'spots', h.spots,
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

select public.note_migration('20261205220000_team_pass.sql');
