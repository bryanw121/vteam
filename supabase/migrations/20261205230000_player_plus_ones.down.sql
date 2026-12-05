-- Undo 20261205230000_player_plus_ones.sql: VTeam players as +1s and in team spots.
-- Players added by someone else leave the game with it (they'd hold spots nobody paid for).
delete from public.event_attendees where added_by is not null or pass_hold_id is not null;
drop trigger if exists trg_event_attendees_return_team_spot on public.event_attendees;
drop function if exists public.return_team_spot();
drop trigger if exists trg_event_attendees_added_guard on public.event_attendees;
drop function if exists public.guard_added_attendee();
drop function if exists public.remove_added_player(uuid, uuid);
drop function if exists public.set_team_spot_player(uuid, uuid);
drop function if exists public.add_player_plus_one(uuid, uuid);
drop function if exists public.notify_added_player(uuid, uuid, uuid, boolean, text);
drop function if exists public.can_add_player(uuid, uuid);

CREATE OR REPLACE FUNCTION public.start_payment_hold()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    set held_at = now(), expires_at = now() + make_interval(mins => public.payment_hold_minutes()), released_at = null, left_at = null
    where public.event_payment_holds.paid_at is null;
  return NEW;
end;
$function$;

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

CREATE OR REPLACE FUNCTION public.remind_payment_holds()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n integer;
begin
  with due as (
    update public.event_payment_holds h set reminded_at = now()
     where h.paid_at is null and h.released_at is null and h.reminded_at is null
       and h.expires_at > now() and h.expires_at <= now() + interval '5 minutes'
    returning h.user_id, h.event_id, h.expires_at
  )
  insert into public.notifications (user_id, notification_type, title, body, data)
  select d.user_id, 'payment_hold',
         greatest(1, ceil(extract(epoch from d.expires_at - now()) / 60))::int || ' min left to pay',
         btrim(e.title) || ': pay on Squarespace to get in.',
         jsonb_build_object('event_id', d.event_id, 'deep_link', '/event/' || d.event_id::text)
    from due d join public.events e on e.id = d.event_id;
  get diagnostics n = row_count;
  return n;
end;
$function$;
drop function if exists public.remind_open_team_spots();
alter table public.event_payment_holds drop column if exists spots_reminded;

delete from public.notifications where notification_type in ('added_to_game', 'removed_from_game', 'teammate_left', 'team_spots_open');
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved'
  ])
);


drop index if exists public.event_attendees_pass_hold_idx;
alter table public.event_attendees drop column if exists pass_hold_id;
alter table public.event_attendees drop column if exists added_by;

select public.unnote_migration('20261205230000_player_plus_ones.sql');
