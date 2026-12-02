-- Refund metrics for admins (#454): Admin metrics → Refunds.
-- Who asks for their money back and how early, what it comes to, who refunds, and how fast hosts
-- answer. Aggregates and names only (like admin_users); test accounts left out.

create or replace function public.admin_refund_metrics(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare v_result jsonb;
begin
  if not public.current_user_is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  with
  excluded as (select user_id from public.metrics_excluded_users),
  -- Every time a paying player left asking for something back: a money request, or an open play credit.
  asks as (
    select r.user_id, r.store_id, r.created_at, r.amount_cents, r.tournament, r.late, r.status,
           r.resolved_at, r.resolved_by, 'money'::text as kind,
           extract(epoch from (e.event_date - r.created_at)) / 3600.0 as hours_before
      from public.payment_refund_requests r join public.events e on e.id = r.event_id
     where r.created_at >= p_from and r.created_at < p_to and r.user_id not in (select user_id from excluded)
    union all
    select c.user_id, c.store_id, c.created_at,
           coalesce((select l.price_cents from public.event_payment_links l where l.event_id = c.event_id), 0),
           false, false, 'credited', c.created_at, null, 'credit',
           extract(epoch from (e.event_date - c.created_at)) / 3600.0
      from public.payment_credits c join public.events e on e.id = c.event_id
     where c.reason = 'left_early' and c.created_at >= p_from and c.created_at < p_to
       and c.user_id not in (select user_id from excluded)
  ),
  -- Money that went back: requests answered Refunded, and refunds Squarespace reported on their own.
  refunds as (
    select s.owner_id as host_id, s.id as store_id, r.amount_cents as cents, r.resolved_at as at, 'tapped'::text as how
      from public.payment_refund_requests r join public.payment_stores s on s.id = r.store_id
     where r.status = 'refunded' and r.resolved_at >= p_from and r.resolved_at < p_to
       -- closed by a refund Squarespace reported: counted once, below
       and not exists (select 1 from public.payment_order_items i
                         where i.store_id = r.store_id and i.refunded_at is not null
                           and (i.order_id = r.order_id or (i.user_id = r.user_id and i.event_id = r.event_id)))
    union all
    select s.owner_id, s.id, i.refunded_cents, i.refunded_at, 'squarespace'
      from public.payment_order_items i join public.payment_stores s on s.id = i.store_id
     where i.refunded_at >= p_from and i.refunded_at < p_to and coalesce(i.refunded_cents, 0) > 0
  ),
  answered as (
    select r.*, s.owner_id as host_id, extract(epoch from (r.resolved_at - r.created_at)) / 3600.0 as hours_to_answer
      from public.payment_refund_requests r join public.payment_stores s on s.id = r.store_id
     where r.resolved_at >= p_from and r.resolved_at < p_to
  ),
  brief as (select id, username, first_name, last_name, avatar_url from public.profiles)
  select jsonb_build_object(
    'asks', (select count(*) from asks),
    'money_asks', (select count(*) from asks where kind = 'money'),
    'credit_leaves', (select count(*) from asks where kind = 'credit'),
    'tournament_asks', (select count(*) from asks where tournament),
    'late_asks', (select count(*) from asks where late),
    'askers', (select count(distinct user_id) from asks),
    'asked_cents', (select coalesce(sum(amount_cents), 0) from asks where kind = 'money'),
    'credited_cents', (select coalesce(sum(amount_cents), 0) from asks where kind = 'credit'),
    'open', (select count(*) from public.payment_refund_requests where status = 'open'
               and user_id not in (select user_id from excluded)),
    'open_cents', (select coalesce(sum(amount_cents), 0) from public.payment_refund_requests where status = 'open'
                     and user_id not in (select user_id from excluded)),
    'refunded', (select count(*) from refunds),
    'refunded_cents', (select coalesce(sum(cents), 0) from refunds),
    'refunded_in_squarespace', (select count(*) from refunds where how = 'squarespace'),
    'credits_given_by_hosts', (select count(*) from answered where status = 'credited'),
    'declined', (select count(*) from answered where status = 'declined'),
    'credits_used', (select count(*) from public.payment_credits where reason = 'used' and created_at >= p_from and created_at < p_to
                       and user_id not in (select user_id from excluded)),
    'median_hours_before', (select round(percentile_cont(0.5) within group (order by hours_before)::numeric, 1) from asks),
    'median_hours_to_answer', (select round(percentile_cont(0.5) within group (order by hours_to_answer)::numeric, 1) from answered),
    'by_when', jsonb_build_array(
      jsonb_build_object('bucket', 'week', 'n', (select count(*) from asks where hours_before >= 168)),
      jsonb_build_object('bucket', 'days', 'n', (select count(*) from asks where hours_before >= 48 and hours_before < 168)),
      jsonb_build_object('bucket', 'day', 'n', (select count(*) from asks where hours_before >= 24 and hours_before < 48)),
      jsonb_build_object('bucket', 'hours', 'n', (select count(*) from asks where hours_before >= 0 and hours_before < 24)),
      jsonb_build_object('bucket', 'after', 'n', (select count(*) from asks where hours_before < 0))
    ),
    'top_askers', coalesce((
      select jsonb_agg(x order by x.asks desc, x.cents desc) from (
        select a.user_id, b.username, b.first_name, b.last_name, b.avatar_url,
               count(*)::int as asks, count(*) filter (where a.kind = 'money')::int as money,
               count(*) filter (where a.kind = 'credit')::int as credits,
               coalesce(sum(a.amount_cents), 0)::int as cents,
               round(percentile_cont(0.5) within group (order by a.hours_before)::numeric, 1) as median_hours_before
          from asks a join brief b on b.id = a.user_id
         group by a.user_id, b.username, b.first_name, b.last_name, b.avatar_url
         order by count(*) desc, sum(a.amount_cents) desc limit 10
      ) x), '[]'::jsonb),
    'top_refunders', coalesce((
      select jsonb_agg(x order by x.refunds desc, x.cents desc) from (
        select h.host_id as user_id, b.username, b.first_name, b.last_name, b.avatar_url,
               h.refunds, h.cents, h.in_squarespace,
               (select count(*)::int from answered a where a.host_id = h.host_id and a.status = 'credited') as credited,
               (select count(*)::int from answered a where a.host_id = h.host_id and a.status = 'declined') as declined,
               (select round(percentile_cont(0.5) within group (order by a.hours_to_answer)::numeric, 1) from answered a where a.host_id = h.host_id) as median_hours_to_answer
          from (select host_id, count(*)::int as refunds, coalesce(sum(cents), 0)::int as cents,
                       count(*) filter (where how = 'squarespace')::int as in_squarespace
                  from refunds group by host_id) h
          join brief b on b.id = h.host_id
         order by h.refunds desc, h.cents desc limit 10
      ) x), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$function$;
revoke all on function public.admin_refund_metrics(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_refund_metrics(timestamptz, timestamptz) to authenticated;
