-- Undo 20261202170000_payment_credit.sql.
drop function if exists public.resolve_refund_request(uuid, text);
drop function if exists public.join_with_credit(uuid);
drop function if exists public.leave_paid_game(uuid, text);
drop function if exists public.payment_refund_cutoff_hours();
drop function if exists public.my_payment_credits();
drop function if exists public.my_credit_for_event(uuid);
drop function if exists public.event_is_tournament(uuid);
drop table if exists public.payment_refund_requests;
drop table if exists public.payment_credits;

create or replace function public.record_payment_matches(p_store_id uuid, p_matched jsonb, p_unmatched jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare m jsonb; marked integer := 0; h_event uuid; h_user uuid; h_released timestamptz; v_user uuid; v_event uuid; v_hold uuid;
begin
  for m in select * from jsonb_array_elements(coalesce(p_matched, '[]'::jsonb)) loop
    insert into public.payment_order_items (store_id, order_id, line_item_id, status, hold_id)
    values (p_store_id, m->>'orderId', m->>'lineItemId', 'matched', (m->>'holdId')::uuid)
    on conflict do nothing;
    if found then
      update public.event_payment_holds set paid_at = now(), order_id = m->>'orderId', line_item_id = m->>'lineItemId'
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
        insert into public.event_payment_holds (event_id, user_id, held_at, expires_at, paid_at, order_id, line_item_id)
        values (v_event, v_user, now(), now(), now(), m->>'orderId', m->>'lineItemId')
        on conflict (event_id, user_id) do update set paid_at = now(), released_at = null,
          order_id = excluded.order_id, line_item_id = excluded.line_item_id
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

alter table public.event_payment_holds drop column if exists paid_with, drop column if exists paid_cents;

delete from public.notifications where notification_type in ('refund_request', 'refund_resolved');
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold'
  ])
);
