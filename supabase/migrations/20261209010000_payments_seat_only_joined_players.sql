-- Pay to join: a payment never seats anyone who didn't join in vteam (Dec 8 2026).
--
-- record_payment_matches used to seat the buyer of an order nobody had joined for, when the
-- order's email was a vteam account and the product was linked to one upcoming game. A store's
-- everyday product (Vex's Individual Day Pass) was linked to a test game, so two real buyers who
-- never opened vteam were put in it. Worst case a game fills with people who never registered.
--
-- Now:
--   1. Orders with no joined player are only recorded (the host's list); nobody is seated.
--   2. Guard (the pattern, not just this path): a payment hold always starts unpaid, from the
--      player joining (start_payment_hold) or as the player's own credit redemption
--      (join_with_credit), and paying never brings back a hold its player left. Since
--      admit_paid_player only seats players with a paid hold, any code that tries to seat a
--      buyer who didn't join fails here.

create or replace function public.record_payment_matches(p_store_id uuid, p_matched jsonb, p_unmatched jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare m jsonb; marked integer := 0; h_event uuid; h_user uuid; h_released timestamptz; h_left timestamptz;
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
          -- A player who joined in vteam and paid gets back in after their time ran out, if
          -- there's room (admit_paid_player never seats over the limit).
          if h_released is not null then
            update public.event_payment_holds set released_at = null where id = (m->>'holdId')::uuid;
          end if;
          perform public.admit_paid_player(h_event, h_user);
        end if;
      end if;
    end if;
  end loop;
  for m in select * from jsonb_array_elements(coalesce(p_unmatched, '[]'::jsonb)) loop
    -- Paid on Squarespace without joining in vteam: recorded for the host's list, nothing else.
    -- Never seated, even when the email is a vteam account (Dec 8 2026: two real buyers of a store's
    -- day pass were put into a test game that happened to use the same product).
    insert into public.payment_order_items (store_id, order_id, order_number, line_item_id, email, amount_cents, product_id, status, reason)
    values (p_store_id, m->>'orderId', m->>'orderNumber', m->>'lineItemId', m->>'email', (m->>'amountCents')::int, m->>'productId', 'unmatched', m->>'reason')
    on conflict do nothing;
  end loop;
  update public.payment_stores set last_synced_at = now() where id = p_store_id;
  return marked;
end;
$$;
revoke all on function public.record_payment_matches(uuid, jsonb, jsonb) from public, anon, authenticated;

create or replace function public.guard_payment_hold()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if TG_OP = 'INSERT' and NEW.paid_at is not null
     and not coalesce(NEW.paid_with = 'credit' and NEW.user_id = auth.uid(), false) then
    raise exception 'a payment hold starts unpaid, from the player joining the game'
      using errcode = '42501';
  end if;
  if TG_OP = 'UPDATE' and OLD.paid_at is null and NEW.paid_at is not null
     and OLD.left_at is not null and NEW.left_at is null then
    raise exception 'paying never brings back a player who left; they join again first'
      using errcode = '42501';
  end if;
  return NEW;
end;
$$;
revoke all on function public.guard_payment_hold() from public, anon, authenticated;

drop trigger if exists event_payment_holds_guard on public.event_payment_holds;
create trigger event_payment_holds_guard
  before insert or update on public.event_payment_holds
  for each row execute function public.guard_payment_hold();

select public.note_migration('20261209010000_payments_seat_only_joined_players.sql');
