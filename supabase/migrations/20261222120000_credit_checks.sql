-- Credits checked against payments every day (Bryan, Dec 22 2026), and free credits kept apart.
--
--   * payment_credit_days: one row per store per day: credits open, given, used, refunded and expired,
--     and what the store was paid. A day can be worked out again from the ledger (record_credit_day).
--   * credit_problems(): every credit must come from a payment the store received (an order line
--     Squarespace reported and vteam matched), from another credit spent on that game, or be free.
--     Also: worth more than was paid, still open after its order was refunded, a spot taken with a
--     credit nobody spent, and a spent credit that names none.
--   * payment_credits.reason 'free': given by the host for nothing (given_by). Worth 0, counted
--     apart, never looked for among the payments. Nothing in the app gives one yet.
--   * Found while writing the check: refunding a team pass took back one credit of its several, and
--     answering its refund request with credit gave one. Both now count every spot.
--   * check-credits (daily) writes yesterday, and any of the last 7 days that is missing;
--     health_problems() reads the last day, so a mismatch reaches the phone and email alerts.

alter table public.payment_credits drop constraint if exists payment_credits_reason_check;
alter table public.payment_credits add constraint payment_credits_reason_check
  check (reason in ('left_early', 'used', 'host_credit', 'cancelled', 'paid_after_leaving', 'refunded', 'expired', 'free'));
alter table public.payment_credits add column given_by uuid references public.profiles(id) on delete set null;
comment on column public.payment_credits.given_by is 'Who gave a free credit (reason free).';

create or replace function public.prepare_payment_credit()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if NEW.spots = 1 then
    NEW.expires_at := coalesce(NEW.expires_at, coalesce(NEW.created_at, now()) + public.payment_credit_lifetime());
    -- A free credit was paid for by nobody, whatever game it came with.
    if NEW.reason = 'free' then NEW.value_cents := 0; end if;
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
     order by (NEW.reason = 'refunded' and c.reason = 'free'), (NEW.reason = 'refunded' and c.event_id is not distinct from NEW.event_id) desc, c.expires_at, c.created_at, c.id
     limit 1;
    if NEW.earned_id is null then
      raise exception 'no open play credit left at this store' using errcode = '22023';
    end if;
  end if;
  return NEW;
end;
$$;

-- How many spots an order line paid for (a team pass pays for several), kept when it is matched:
-- the hold goes when the player leaves.
alter table public.payment_order_items add column spots integer check (spots is null or spots > 0);
create or replace function public.set_order_item_spots()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if NEW.spots is null and NEW.hold_id is not null then
    select greatest(h.spots, 1) into NEW.spots from public.event_payment_holds h where h.id = NEW.hold_id;
  end if;
  return NEW;
end;
$$;
revoke all on function public.set_order_item_spots() from public, anon, authenticated;
create trigger trg_payment_order_items_spots
  before insert or update of hold_id on public.payment_order_items
  for each row execute function public.set_order_item_spots();

-- ── A team pass refunded, or credited instead: every spot it paid for ─────────────────────────
create or replace function public.record_payment_refunds(p_store_id uuid, p_refunds jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare r jsonb; i record; e record; n integer := 0; v_req uuid; v_credit integer; v_take integer;
begin
  for r in select * from jsonb_array_elements(coalesce(p_refunds, '[]'::jsonb)) loop
    for i in
      update public.payment_order_items
         set refunded_at = now(), refunded_cents = greatest(0, (r->>'refundedCents')::int)
       where store_id = p_store_id and order_id = r->>'orderId' and refunded_at is null
         and user_id is not null and coalesce((r->>'refundedCents')::int, 0) > 0
      returning user_id, event_id, order_id, amount_cents, refunded_cents, greatest(coalesce(payment_order_items.spots, 1), 1) as spots
    loop
      n := n + 1;
      select id, title into e from public.events where id = i.event_id;

      -- 1. Their refund request closes.
      update public.payment_refund_requests set status = 'refunded', resolved_at = now()
       where store_id = p_store_id and user_id = i.user_id and status = 'open'
         and (order_id = i.order_id or (order_id is null and event_id = i.event_id))
      returning id into v_req;
      if v_req is not null then
        insert into public.notifications (user_id, notification_type, title, body, data)
        values (i.user_id, 'refund_resolved', 'Refund sorted',
                coalesce(btrim(e.title), 'Your game') || ': refunded to how you paid on Squarespace.',
                jsonb_build_object('event_id', i.event_id, 'deep_link', case when i.event_id is null then '/profile' else '/event/' || i.event_id::text end));
        continue;
      end if;

      -- 2. They already got a credit for this game: money instead, so the credit goes (if still there).
      -- A team pass left one per spot: a full refund takes them all, a part refund as many as it paid for
      -- (Dec 22 2026: one went whatever was refunded). Free credits are never taken for it.
      if exists (select 1 from public.payment_credits
                  where user_id = i.user_id and store_id = p_store_id and event_id is not distinct from i.event_id
                    and reason in ('left_early', 'paid_after_leaving', 'cancelled', 'host_credit'))
         and not exists (select 1 from public.payment_credits
                  where user_id = i.user_id and store_id = p_store_id and event_id is not distinct from i.event_id and reason = 'refunded') then
        perform pg_advisory_xact_lock(hashtextextended('payment_credit:' || i.user_id::text, 0));
        v_take := case when coalesce(i.amount_cents, 0) = 0 or i.refunded_cents >= i.amount_cents then i.spots
                       else greatest(1, i.refunded_cents * i.spots / i.amount_cents) end;
        select least(count(*), v_take)::int into v_credit
          from public.payment_credits_open where user_id = i.user_id and store_id = p_store_id and reason <> 'free';
        for v_take in 1 .. v_credit loop
          insert into public.payment_credits (user_id, store_id, spots, reason, event_id)
          values (i.user_id, p_store_id, -1, 'refunded', i.event_id);
        end loop;
        insert into public.notifications (user_id, notification_type, title, body, data)
        values (i.user_id, 'refund_resolved', 'Refund sorted',
                coalesce(btrim(e.title), 'Your game') || ': refunded to how you paid'
                  || case when v_credit > 1 then ', so the ' || v_credit || ' open play credits for it are gone.'
                          when v_credit = 1 then ', so the open play credit for it is gone.' else '.' end,
                jsonb_build_object('event_id', i.event_id, 'deep_link', '/settings/payments'));
        continue;
      end if;

      -- 3. Still in the game: they stay in; People shows Refunded.
      update public.event_payments set refunded_at = now()
       where event_id = i.event_id and user_id = i.user_id and refunded_at is null;
      if found then
        insert into public.notifications (user_id, notification_type, title, body, data)
        values (i.user_id, 'refund_resolved', 'Refunded',
                coalesce(btrim(e.title), 'Your game') || ': the host refunded you. You''re still in.',
                jsonb_build_object('event_id', i.event_id, 'deep_link', '/event/' || i.event_id::text));
      end if;
    end loop;
  end loop;
  update public.payment_stores set refunds_checked_at = now() where id = p_store_id;
  return n;
end;
$$;
revoke all on function public.record_payment_refunds(uuid, jsonb) from public, anon, authenticated;

create or replace function public.resolve_refund_request(p_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare r record; v_body text; v_spots integer := 1;
begin
  if p_action not in ('refunded', 'credited', 'declined') then raise exception 'unknown action' using errcode = '22023'; end if;
  select * into r from public.payment_refund_requests where id = p_id for update;
  if not found or not public.can_use_payment_store(r.store_id) then raise exception 'not your store' using errcode = '42501'; end if;
  if r.status <> 'open' then raise exception 'already answered' using errcode = '22023'; end if;
  if p_action = 'credited' and r.tournament then raise exception 'tournaments get no credit' using errcode = '22023'; end if;
  update public.payment_refund_requests set status = p_action, resolved_at = now(), resolved_by = auth.uid() where id = p_id;
  if p_action = 'credited' then
    -- One credit per spot paid for (a team pass pays for several), less any already given for it.
    select greatest(1, coalesce(sum(coalesce(i.spots, 1)), 1)::int
             - (select count(*)::int from public.payment_credits c
                 where c.user_id = r.user_id and c.store_id = r.store_id and c.event_id = r.event_id and c.spots = 1 and c.reason <> 'free'))
      into v_spots
      from public.payment_order_items i
     where i.store_id = r.store_id and i.order_id = r.order_id and i.user_id = r.user_id;
    -- Worth what was paid for each: the hold is gone by now, and the game's price is for one spot.
    insert into public.payment_credits (user_id, store_id, spots, reason, event_id, value_cents)
    select r.user_id, r.store_id, 1, 'host_credit', r.event_id, r.amount_cents / v_spots from generate_series(1, v_spots);
  end if;
  v_body := case p_action
    when 'refunded' then r.event_title || ': refunded to how you paid on Squarespace.'
    when 'credited' then r.event_title || case when v_spots > 1 then ': you have ' || v_spots || ' open play credits for your next games there.'
                                                 else ': you have an open play credit for your next game there.' end
    else r.event_title || ': the host didn''t refund this one.' end;
  insert into public.notifications (user_id, notification_type, title, body, data)
  values (r.user_id, 'refund_resolved',
          case p_action when 'declined' then 'No refund' else 'Refund sorted' end, v_body,
          jsonb_build_object('event_id', r.event_id, 'deep_link', case when r.event_id is null then '/profile' else '/event/' || r.event_id::text end));
end;
$$;
revoke all on function public.resolve_refund_request(uuid, text) from public, anon;
grant execute on function public.resolve_refund_request(uuid, text) to authenticated;

-- ── The daily check ─────────────────────────────────────────────────────────────────────────────
create table public.payment_credit_days (
  store_id uuid not null references public.payment_stores(id) on delete cascade,
  -- The UTC day the row sums up; "open" is at its end.
  day date not null,
  open_paid integer not null,
  open_free integer not null,
  open_value_cents integer not null,
  given_paid integer not null,
  given_free integer not null,
  used integer not null,
  refunded integer not null,
  expired integer not null,
  payments integer not null,
  payments_cents integer not null,
  refunds_cents integer not null,
  -- [{"check": "...", "detail": "..."}], empty when everything matches.
  problems jsonb not null default '[]'::jsonb,
  checked_at timestamptz not null default now(),
  primary key (store_id, day)
);
-- Server only: no policy, no grants.
alter table public.payment_credit_days enable row level security;
revoke all on public.payment_credit_days from anon, authenticated;

/** What doesn't add up between a store's credits and its payments; no rows when all is well. No names: it goes to a phone and an email. */
create or replace function public.credit_problems(p_store_id uuid)
returns table (check_name text, detail text)
language sql
stable
security definer
set search_path = public
as $$
  with given as (
    select c.user_id, c.event_id, count(*)::int as n, coalesce(sum(c.value_cents), 0)::int as cents
      from public.payment_credits c
     where c.store_id = p_store_id and c.spots = 1 and c.reason <> 'free' and c.event_id is not null
     group by c.user_id, c.event_id
  ),
  paid as (
    select i.user_id, i.event_id, sum(coalesce(i.spots, 1))::int as spots, sum(i.amount_cents)::int as cents,
           bool_and(i.amount_cents is not null) as known,
           bool_and(i.refunded_at is not null and i.refunded_cents >= i.amount_cents) as refunded
      from public.payment_order_items i
     where i.store_id = p_store_id and i.user_id is not null and i.event_id is not null
     group by i.user_id, i.event_id
  ),
  spent as (
    select c.user_id, c.event_id, count(*)::int as n
      from public.payment_credits c
     where c.store_id = p_store_id and c.reason = 'used' and c.event_id is not null
     group by c.user_id, c.event_id
  ),
  open as (
    select o.user_id, o.event_id, count(*)::int as n
      from public.payment_credits_open o
     where o.store_id = p_store_id and o.reason <> 'free' and o.event_id is not null
     group by o.user_id, o.event_id
  ),
  found as (
    select 'no payment' as check_name, sum(g.n - coalesce(p.spots, 0) - coalesce(s.n, 0))::int as n
      from given g left join paid p using (user_id, event_id) left join spent s using (user_id, event_id)
     where g.n > coalesce(p.spots, 0) + coalesce(s.n, 0)
    union all
    select 'worth too much', count(*)::int
      from given g join paid p using (user_id, event_id) left join spent s using (user_id, event_id)
     where s.n is null and p.known and g.cents > p.cents
    union all
    select 'refunded', sum(o.n)::int
      from open o join paid p using (user_id, event_id) left join spent s using (user_id, event_id)
     where p.refunded and s.n is null
    union all
    select 'spot without a credit', count(*)::int
      from public.event_payment_holds h
      join public.event_payment_links l on l.event_id = h.event_id and l.store_id = p_store_id
     where h.paid_with = 'credit' and h.paid_at is not null
       and not exists (select 1 from public.payment_credits c where c.user_id = h.user_id and c.event_id = h.event_id and c.reason = 'used')
    union all
    select 'spent from nowhere', count(*)::int
      from public.payment_credits c
      left join public.payment_credits e on e.id = c.earned_id
     where c.store_id = p_store_id and c.spots = -1
       and (e.id is null or e.spots <> 1 or e.store_id <> c.store_id or e.user_id <> c.user_id)
  )
  select f.check_name, f.n || case f.check_name
           when 'no payment' then ' given with no payment behind them'
           when 'worth too much' then ' games where credits are worth more than was paid'
           when 'refunded' then ' still open after their payment was refunded'
           when 'spot without a credit' then ' spots taken with a credit that was never spent'
           else ' spent without a credit to spend' end
    from found f where f.n > 0
$$;
revoke all on function public.credit_problems(uuid) from public, anon, authenticated;

/** Writes one day (UTC) for every store with a credit or a matched payment. Running it again replaces the day. */
create or replace function public.record_credit_day(p_day date default ((now() at time zone 'UTC')::date - 1))
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_from timestamptz := p_day::timestamp at time zone 'UTC'; v_to timestamptz := (p_day + 1)::timestamp at time zone 'UTC'; n integer;
begin
  insert into public.payment_credit_days (store_id, day, open_paid, open_free, open_value_cents, given_paid, given_free,
                                          used, refunded, expired, payments, payments_cents, refunds_cents, problems, checked_at)
  select s.id, p_day, o.paid, o.free, o.cents, m.given_paid, m.given_free, m.used, m.refunded, m.expired,
         i.payments, i.cents, i.refunds,
         coalesce((select jsonb_agg(jsonb_build_object('check', p.check_name, 'detail', p.detail)) from public.credit_problems(s.id) p), '[]'::jsonb),
         now()
    from public.payment_stores s
    cross join lateral (
      select count(*) filter (where c.reason <> 'free')::int as paid, count(*) filter (where c.reason = 'free')::int as free,
             coalesce(sum(c.value_cents), 0)::int as cents
        from public.payment_credits c
       where c.store_id = s.id and c.spots = 1 and c.created_at < v_to
         and not exists (select 1 from public.payment_credits u where u.earned_id = c.id and u.created_at < v_to)) o
    cross join lateral (
      select count(*) filter (where c.spots = 1 and c.reason <> 'free')::int as given_paid,
             count(*) filter (where c.reason = 'free')::int as given_free,
             count(*) filter (where c.reason = 'used')::int as used,
             count(*) filter (where c.reason = 'refunded')::int as refunded,
             count(*) filter (where c.reason = 'expired')::int as expired
        from public.payment_credits c
       where c.store_id = s.id and c.created_at >= v_from and c.created_at < v_to) m
    cross join lateral (
      select count(*) filter (where i.created_at >= v_from and i.created_at < v_to)::int as payments,
             coalesce(sum(i.amount_cents) filter (where i.created_at >= v_from and i.created_at < v_to), 0)::int as cents,
             coalesce(sum(i.refunded_cents) filter (where i.refunded_at >= v_from and i.refunded_at < v_to), 0)::int as refunds
        from public.payment_order_items i
       where i.store_id = s.id and i.event_id is not null) i
   where exists (select 1 from public.payment_credits c where c.store_id = s.id and c.created_at < v_to)
      or exists (select 1 from public.payment_order_items x where x.store_id = s.id and x.event_id is not null and x.created_at < v_to)
  on conflict (store_id, day) do update set
    open_paid = excluded.open_paid, open_free = excluded.open_free, open_value_cents = excluded.open_value_cents,
    given_paid = excluded.given_paid, given_free = excluded.given_free, used = excluded.used, refunded = excluded.refunded,
    expired = excluded.expired, payments = excluded.payments, payments_cents = excluded.payments_cents,
    refunds_cents = excluded.refunds_cents, problems = excluded.problems, checked_at = excluded.checked_at;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.record_credit_day(date) from public, anon, authenticated;

/** Daily: yesterday, and any of the 7 days before it that was missed. */
create or replace function public.check_credits()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_day date; v_yesterday date := (now() at time zone 'UTC')::date - 1; n integer := 0;
begin
  for v_day in select d::date from generate_series(v_yesterday - 7, v_yesterday, interval '1 day') d loop
    if v_day = v_yesterday or not exists (select 1 from public.payment_credit_days where day = v_day) then
      n := n + public.record_credit_day(v_day);
    end if;
  end loop;
  return n;
end;
$$;
revoke all on function public.check_credits() from public, anon, authenticated;

create or replace function public.health_problems(p_probe_site boolean default true)
returns table (check_name text, detail text)
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare r record; v_status integer; v_url text;
begin
  -- The site answers.
  if p_probe_site then
    select site_url into v_url from public.alert_config;
    if v_url is not null then
      begin
        perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '10000');
        select status into v_status from extensions.http_get(v_url);
      exception when others then v_status := null;
      end;
      if v_status is distinct from 200 then
        check_name := 'site: vteamvolleyball.com'; detail := 'answered ' || coalesce(v_status::text, 'nothing (timeout or error)');
        return next;
      end if;
    end if;
  end if;

  -- Cron jobs: present, active, recently successful, not failing on and off.
  if to_regclass('cron.job') is not null then
    for r in
      select x.jobname, x.max_age_minutes, j.jobid, j.active,
             (select max(d.end_time) from cron.job_run_details d where d.jobid = j.jobid and d.status = 'succeeded') as last_ok,
             (select count(*) from cron.job_run_details d where d.jobid = j.jobid and d.status = 'failed' and d.start_time > now() - interval '24 hours') as failed
        from public.alert_job_expectations x left join cron.job j on j.jobname = x.jobname
    loop
      if r.jobid is null then
        if r.jobname <> 'kudos-reminders' or exists (select 1 from public.alert_config) then
          check_name := 'job: ' || r.jobname; detail := 'missing'; return next;
        end if;
      elsif not r.active then
        check_name := 'job: ' || r.jobname; detail := 'turned off'; return next;
      elsif r.last_ok is null or r.last_ok < now() - make_interval(mins => r.max_age_minutes) then
        check_name := 'job: ' || r.jobname;
        detail := 'no successful run since ' || coalesce(to_char(r.last_ok at time zone 'America/Chicago', 'Mon DD HH12:MI AM'), 'ever')
                  || ' (limit ' || r.max_age_minutes || ' min)';
        return next;
      elsif r.failed >= 3 then
        check_name := 'job: ' || r.jobname; detail := r.failed || ' failed runs in 24 h'; return next;
      end if;
    end loop;
  end if;

  -- Outside schedules (Skelly imports), same limits as scripts/feed-freshness.mjs.
  if coalesce((select max(updated_at) from public.external_sessions where region = 'austin'), '-infinity') < now() - interval '3 hours' then
    check_name := 'feed: outside sessions'; detail := 'no import in 3 h'; return next;
  end if;
  if coalesce((select max(updated_at) from public.external_programs), '-infinity') < now() - interval '6 hours' then
    check_name := 'feed: leagues and tournaments'; detail := 'no import in 6 h'; return next;
  end if;

  -- Players waiting to pay, and Squarespace hasn't been checked for them.
  for r in
    select s.name, count(*) as waiting
      from public.event_payment_holds h
      join public.event_payment_links l on l.event_id = h.event_id
      join public.payment_stores s on s.id = l.store_id
     where h.paid_at is null and h.released_at is null and h.held_at < now() - interval '10 minutes'
       and coalesce(s.last_synced_at, '-infinity') < now() - interval '10 minutes'
     group by s.name
  loop
    check_name := 'payments: ' || r.name; detail := r.waiting || ' players waiting, no Squarespace check in 10 min'; return next;
  end loop;

  -- Usage metrics are kept forever (Dec 2 2026): say when they outgrow their budget, so old raw
  -- months can move to Storage before the database fills (their summaries stay).
  if public.metrics_storage_mb() > 1024 then
    check_name := 'storage: usage metrics';
    detail := public.metrics_storage_mb() || ' MB, over the 1 GB budget: archive raw months older than a year';
    return next;
  end if;

  -- Exports to Google (BigQuery nightly, database backup weekly): only once one has run, so
  -- nothing is reported before the export is set up (Dec 2 2026).
  -- (The CASEs live in the query: in a PL/pgSQL IF, the first THEN ends the condition.)
  for r in
    select e.last_ok_at,
           case e.kind when 'nightly' then interval '48 hours' else interval '9 days' end as max_age,
           case e.kind when 'nightly' then 'BigQuery nightly' else 'weekly backup' end as label
      from public.export_runs e
  loop
    if r.last_ok_at < now() - r.max_age then
      check_name := 'export: ' || r.label;
      detail := 'no successful run since ' || to_char(r.last_ok_at at time zone 'America/Chicago', 'Mon DD HH12:MI AM');
      return next;
    end if;
  end loop;

  -- Who is in each game (Dec 9 2026): over a limit, in a paid game without paying, or in by an
  -- unknown way. roster_problems() says which.
  for r in select * from public.roster_problems() loop
    check_name := r.check_name; detail := r.detail; return next;
  end loop;

  -- Open play credits against the payments behind them (Dec 22 2026): the last daily check's findings.
  for r in
    select s.name, p->>'detail' as detail
      from public.payment_credit_days d
      join public.payment_stores s on s.id = d.store_id
      cross join lateral jsonb_array_elements(d.problems) p
     where d.day = (select max(x.day) from public.payment_credit_days x)
  loop
    check_name := 'credits: ' || r.name; detail := r.detail; return next;
  end loop;
  -- The Supabase plan's limits (Dec 9 2026): anything at 75% or more.
  for r in select * from public.plan_limit_problems() loop
    check_name := r.check_name; detail := r.detail; return next;
  end loop;

  -- The rest of job_health(): points, crashes, webhook calls.
  for r in select * from public.job_health() h where h.check_name in ('points: unpaid attendees', 'app: crashes', 'pg_net: responses') loop
    if (r.check_name = 'pg_net: responses' and r.failures_24h >= 3) or (r.check_name <> 'pg_net: responses' and r.ok = false) then
      check_name := r.check_name; detail := r.detail; return next;
    end if;
  end loop;
end;
$$;
revoke all on function public.health_problems(boolean) from public, anon, authenticated;

insert into public.alert_job_expectations (jobname, max_age_minutes) values
  ('award-event-points', 45),
  ('event-reminders', 30),
  ('new-game-alerts', 30),
  ('poll-closed', 30),
  ('ingest-schelagg-feed', 150),
  ('ingest-schelagg-programs', 270),
  ('kudos-reminders', 30),
  ('prune-app-events', 1560),
  ('prune-app-online', 1560),
  ('expire-payment-credits', 150),
  ('prune-search-terms', 1560),
  ('payment-holds', 10),
  ('prune-rate-limits', 150),
  ('sample-app-online', 10),
  ('vclub-maintenance-cleanup', 1560),
  ('check-push-receipts', 120),
  ('health-alerts', 20),
  ('check-credits', 1560)
on conflict (jobname) do update set max_age_minutes = excluded.max_age_minutes;

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron not installed; schedule check-credits manually';
    return;
  end if;
  perform cron.unschedule(jobid) from cron.job where jobname = 'check-credits';
  perform cron.schedule('check-credits', '20 9 * * *', 'select public.check_credits();');
end $$;

select public.note_migration('20261222120000_credit_checks.sql');
