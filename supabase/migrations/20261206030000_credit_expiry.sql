-- Open play credits expire a year after they're given, with reminders (Bryan, Dec 5 2026), and
-- the host sees every credit open at their store.
--
-- One source: the payment_credits ledger. A credit is "open" when it is a +1 row that no −1 row
-- has used up (`earned_id`). Every −1 row (used, refunded, expired) names the +1 it uses up, oldest
-- first, so sum(spots) and the count of open rows are always the same number, and the player's
-- screens and the host's list read the same rows (`payment_credits_open`).
--   * expires_at: on +1 rows, a year after they're given.
--   * value_cents: on +1 rows, what was paid for that spot, so the host's total holds when the
--     price changes (a credit is still one spot, whatever the game costs then).
--   * expire-payment-credits (hourly): reminds 30 and 7 days before, then writes the 'expired' row.

alter table public.payment_credits
  add column expires_at timestamptz,
  add column value_cents integer check (value_cents is null or value_cents >= 0),
  add column earned_id uuid references public.payment_credits(id) on delete cascade,
  add column reminded_days integer;
create unique index payment_credits_earned_once on public.payment_credits (earned_id) where earned_id is not null;

alter table public.payment_credits drop constraint if exists payment_credits_reason_check;
alter table public.payment_credits add constraint payment_credits_reason_check
  check (reason in ('left_early', 'used', 'host_credit', 'cancelled', 'paid_after_leaving', 'refunded', 'expired'));

/** How long a credit lasts. */
create or replace function public.payment_credit_lifetime()
returns interval language sql immutable as $$ select interval '1 year' $$;

-- Credits given before this change: a year from when they were given; uses link oldest first.
do $$
declare r record; v_earned uuid;
begin
  update public.payment_credits set expires_at = created_at + public.payment_credit_lifetime() where spots = 1 and expires_at is null;
  for r in select id, user_id, store_id from public.payment_credits where spots = -1 and earned_id is null order by created_at, id loop
    select c.id into v_earned from public.payment_credits c
     where c.user_id = r.user_id and c.store_id = r.store_id and c.spots = 1
       and not exists (select 1 from public.payment_credits u where u.earned_id = c.id)
     order by c.expires_at, c.created_at, c.id limit 1;
    update public.payment_credits set earned_id = v_earned where id = r.id;
  end loop;
end $$;

-- ── Every row is filled in on the way in: writers need no changes ──────────────────────────────
create or replace function public.prepare_payment_credit()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if NEW.spots = 1 then
    NEW.expires_at := coalesce(NEW.expires_at, coalesce(NEW.created_at, now()) + public.payment_credit_lifetime());
    -- What was paid for one spot: the game's hold (a team pass splits by spots), else its price.
    if NEW.value_cents is null and NEW.event_id is not null then
      select (h.paid_cents / greatest(h.spots, 1)) into NEW.value_cents
        from public.event_payment_holds h
       where h.event_id = NEW.event_id and h.user_id = NEW.user_id and h.paid_at is not null and h.paid_cents is not null;
      if NEW.value_cents is null then
        select l.price_cents into NEW.value_cents from public.event_payment_links l where l.event_id = NEW.event_id;
      end if;
    end if;
    NEW.earned_id := null;
  elsif NEW.earned_id is null then
    -- A −1 uses up the credit that expires first (a refund takes back that game's credit if open).
    perform pg_advisory_xact_lock(hashtextextended('payment_credit:' || NEW.user_id::text, 0));
    select c.id into NEW.earned_id
      from public.payment_credits_open c
     where c.user_id = NEW.user_id and c.store_id = NEW.store_id
     order by (NEW.reason = 'refunded' and c.event_id is not distinct from NEW.event_id) desc, c.expires_at, c.created_at, c.id
     limit 1;
    if NEW.earned_id is null then
      raise exception 'no open play credit left at this store' using errcode = '22023';
    end if;
  end if;
  return NEW;
end;
$$;

-- ── The one definition of an open credit ────────────────────────────────────────────────────────
create view public.payment_credits_open with (security_invoker = true) as
  select c.id, c.user_id, c.store_id, c.event_id, c.reason, c.value_cents, c.expires_at, c.created_at, c.reminded_days
    from public.payment_credits c
   where c.spots = 1
     and not exists (select 1 from public.payment_credits u where u.earned_id = c.id);
grant select on public.payment_credits_open to authenticated;

create trigger trg_payment_credits_prepare
  before insert on public.payment_credits
  for each row execute function public.prepare_payment_credit();

-- ── Player: credits at each store, with when they expire ───────────────────────────────────────
drop function if exists public.my_payment_credits();
create function public.my_payment_credits()
returns table (store_id uuid, store_name text, spots integer, expiries jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select o.store_id, s.name, count(*)::int,
         (select jsonb_agg(jsonb_build_object('expires_at', x.expires_at, 'credits', x.n) order by x.expires_at)
            from (select min(o2.expires_at) as expires_at, count(*)::int as n
                    from public.payment_credits_open o2
                   where o2.user_id = auth.uid() and o2.store_id = o.store_id
                   group by date_trunc('day', o2.expires_at)) x)
    from public.payment_credits_open o join public.payment_stores s on s.id = o.store_id
   where o.user_id = auth.uid()
   group by o.store_id, s.name
   order by s.name
$$;
revoke all on function public.my_payment_credits() from public, anon;
grant execute on function public.my_payment_credits() to authenticated;

/** The game page's note: the caller's credits there that expire first. */
create or replace function public.my_credit_expiry_for_event(p_event_id uuid)
returns table (expires_at timestamptz, credits integer)
language sql
stable
security definer
set search_path = public
as $$
  select min(o.expires_at), count(*)::int
    from public.payment_credits_open o
    join public.event_payment_links l on l.store_id = o.store_id and l.event_id = p_event_id
   where o.user_id = auth.uid() and not public.event_is_tournament(p_event_id)
   group by date_trunc('day', o.expires_at) order by 1 limit 1
$$;
revoke all on function public.my_credit_expiry_for_event(uuid) from public, anon;
grant execute on function public.my_credit_expiry_for_event(uuid) to authenticated;

-- ── Host: every open credit at their store, per player ─────────────────────────────────────────
create or replace function public.store_open_credits(p_store_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.can_use_payment_store(p_store_id) then raise exception 'not your store' using errcode = '42501'; end if;
  return jsonb_build_object(
    -- Today's price: the store's next open play game, else its latest.
    'price_cents', (select l.price_cents from public.event_payment_links l join public.events e on e.id = l.event_id
                     where l.store_id = p_store_id and e.cancelled_at is null and not public.event_is_tournament(e.id)
                     order by (e.event_date >= now()) desc, case when e.event_date >= now() then e.event_date end, e.event_date desc limit 1),
    'players', coalesce((select jsonb_agg(p order by p->>'next_expires_at', p->>'name') from (
       select jsonb_build_object(
                'user_id', o.user_id,
                'name', coalesce(nullif(btrim(concat_ws(' ', pr.first_name, left(pr.last_name, 1))), ''), pr.username, 'A player'),
                'credits', count(*),
                'value_cents', coalesce(sum(o.value_cents), 0),
                'next_expires_at', min(o.expires_at),
                'expiring_soon', count(*) filter (where o.expires_at < now() + interval '30 days')) as p
         from public.payment_credits_open o join public.profiles pr on pr.id = o.user_id
        where o.store_id = p_store_id
        group by o.user_id, pr.first_name, pr.last_name, pr.username) q), '[]'::jsonb));
end;
$$;
revoke all on function public.store_open_credits(uuid) from public, anon;
grant execute on function public.store_open_credits(uuid) to authenticated;

-- ── Hourly: remind at 30 and 7 days, then expire ────────────────────────────────────────────────
create or replace function public.expire_payment_credits()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare r record; v_days integer; expired integer := 0;
begin
  -- Reminders, one per player and store per window (the soonest window they're in).
  foreach v_days in array array[7, 30] loop
    for r in
      select o.user_id, o.store_id, s.name as store_name, count(*)::int as n, min(o.expires_at) as soonest
        from public.payment_credits_open o join public.payment_stores s on s.id = o.store_id
       where o.expires_at > now() and o.expires_at <= now() + make_interval(days => v_days)
         and coalesce(o.reminded_days, 999) > v_days
       group by o.user_id, o.store_id, s.name
    loop
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (r.user_id, 'credit_expiring',
              case when r.n = 1 then 'An open play credit expires ' else r.n || ' open play credits expire ' end
                || case when v_days = 7 then 'this week' else 'within a month' end,
              'Use ' || case when r.n = 1 then 'it' else 'them' end || ' on any open play game with ' || btrim(r.store_name) || '.',
              jsonb_build_object('store_id', r.store_id, 'deep_link', '/settings/payments'));
      update public.payment_credits c set reminded_days = v_days
       from public.payment_credits_open o
       where c.id = o.id and o.user_id = r.user_id and o.store_id = r.store_id
         and o.expires_at <= now() + make_interval(days => v_days) and coalesce(o.reminded_days, 999) > v_days;
    end loop;
  end loop;

  -- Expiry: an 'expired' row uses up each credit past its date; the player is told once per store.
  for r in
    select o.user_id, o.store_id, s.name as store_name, array_agg(o.id) as ids
      from public.payment_credits_open o join public.payment_stores s on s.id = o.store_id
     where o.expires_at <= now()
     group by o.user_id, o.store_id, s.name
  loop
    insert into public.payment_credits (user_id, store_id, spots, reason, event_id, earned_id)
    select r.user_id, r.store_id, -1, 'expired', c.event_id, c.id from public.payment_credits c where c.id = any (r.ids);
    expired := expired + coalesce(array_length(r.ids, 1), 0);
    insert into public.notifications (user_id, notification_type, title, body, data)
    values (r.user_id, 'credit_expired',
            case when array_length(r.ids, 1) = 1 then 'An open play credit expired' else array_length(r.ids, 1) || ' open play credits expired' end,
            'They were for open play with ' || btrim(r.store_name) || ', and lasted a year.',
            jsonb_build_object('store_id', r.store_id, 'deep_link', '/settings/payments'));
  end loop;
  return expired;
end;
$$;
revoke all on function public.expire_payment_credits() from public, anon, authenticated;

alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved', 'added_to_game', 'removed_from_game', 'teammate_left', 'team_spots_open', 'credit_expiring', 'credit_expired'
  ])
);

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron not installed; schedule expire-payment-credits manually';
    return;
  end if;
  perform cron.unschedule(jobid) from cron.job where jobname = 'expire-payment-credits';
  perform cron.schedule('expire-payment-credits', '41 * * * *', 'select public.expire_payment_credits();');
end $$;

select public.note_migration('20261206030000_credit_expiry.sql');
