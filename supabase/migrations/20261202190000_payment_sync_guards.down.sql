-- Undo 20261202190000_payment_sync_guards.sql (functions go back to 20261202170000 / 20261201090000).
drop trigger if exists trg_events_settle_payments_on_cancel on public.events;
drop function if exists public.settle_payments_on_cancel();
drop trigger if exists trg_event_attendees_payment_left on public.event_attendees;
drop function if exists public.mark_payment_hold_left();
drop function if exists public.settle_unplayable_payment(uuid, text);

delete from public.payment_credits where reason in ('cancelled', 'paid_after_leaving');
alter table public.payment_credits drop constraint if exists payment_credits_reason_check;
alter table public.payment_credits add constraint payment_credits_reason_check check (reason in ('left_early', 'used', 'host_credit'));

-- Soft-removed stores were removed: remove them for real, as before.
delete from public.payment_stores where removed_at is not null;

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

alter table public.event_payment_holds drop column if exists left_at;
alter table public.payment_stores drop column if exists removed_at;
