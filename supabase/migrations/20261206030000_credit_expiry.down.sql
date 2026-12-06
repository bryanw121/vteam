-- Undo credit expiry: no expiry, reminders, host list or used-up links.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'expire-payment-credits';
  end if;
end $$;
drop function if exists public.expire_payment_credits();
drop function if exists public.store_open_credits(uuid);
drop function if exists public.my_credit_expiry_for_event(uuid);
drop trigger if exists trg_payment_credits_prepare on public.payment_credits;
drop function if exists public.prepare_payment_credit();
drop function if exists public.my_payment_credits();
create or replace function public.my_payment_credits()
returns table (store_id uuid, store_name text, spots integer)
language sql
stable
security definer
set search_path = public
as $$
  select c.store_id, s.name, sum(c.spots)::int
    from public.payment_credits c join public.payment_stores s on s.id = c.store_id
   where c.user_id = auth.uid()
   group by c.store_id, s.name
  having sum(c.spots) > 0
   order by s.name
$$;
revoke all on function public.my_payment_credits() from public, anon;
grant execute on function public.my_payment_credits() to authenticated;
drop view if exists public.payment_credits_open;
drop function if exists public.payment_credit_lifetime();
delete from public.payment_credits where reason = 'expired';
alter table public.payment_credits drop constraint if exists payment_credits_reason_check;
alter table public.payment_credits add constraint payment_credits_reason_check
  check (reason in ('left_early', 'used', 'host_credit', 'cancelled', 'paid_after_leaving', 'refunded'));
drop index if exists public.payment_credits_earned_once;
alter table public.payment_credits drop column if exists reminded_days, drop column if exists earned_id,
  drop column if exists value_cents, drop column if exists expires_at;
delete from public.notifications where notification_type in ('credit_expiring', 'credit_expired');
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved', 'added_to_game', 'removed_from_game', 'teammate_left', 'team_spots_open'
  ])
);

select public.unnote_migration('20261206030000_credit_expiry.sql');
