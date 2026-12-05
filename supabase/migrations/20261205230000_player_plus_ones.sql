-- Plus ones who are on VTeam (Dec 5 2026). A +1 used to be only a name, so a friend who already
-- has a VTeam account earned no points and got no reminders. Now a player can bring a VTeam
-- player as their +1, and a Team pass holder can fill a team spot with one: either way that player
-- is a real attendee (points, cheers, reminders, the game on their schedule), in right away and
-- told so, and free to leave. A team spot a player leaves goes back to the team, not to the
-- waitlist.
--
-- Who can be added: a friend, or someone who played a game with you in the last 180 days, who
-- hasn't silenced you. A plain +1 can't be added to a game paid on Squarespace (they join and pay
-- themselves) or one that needs the host's approval; a team spot is already paid for.

alter table public.event_attendees add column added_by uuid references public.profiles(id) on delete set null;
alter table public.event_attendees add column pass_hold_id uuid references public.event_payment_holds(id) on delete cascade;
create index event_attendees_pass_hold_idx on public.event_attendees (pass_hold_id) where pass_hold_id is not null;

-- ── Only the server sets who added a player, or which team spot they fill ──────────────────────
create or replace function public.guard_added_attendee()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  -- Runs as the caller (security invoker), so current_user tells a player from server-side
  -- writers (definer functions, the service role), which are trusted.
  if current_user not in ('authenticated', 'anon') then return NEW; end if;
  if TG_OP = 'INSERT' then
    if NEW.added_by is not null or NEW.pass_hold_id is not null then
      raise exception 'players are added through add_player_plus_one' using errcode = '42501';
    end if;
  elsif (NEW.added_by, NEW.pass_hold_id) is distinct from (OLD.added_by, OLD.pass_hold_id) then
    raise exception 'who added a player can''t be changed' using errcode = '42501';
  end if;
  return NEW;
end;
$$;
create trigger trg_event_attendees_added_guard
  before insert or update on public.event_attendees
  for each row execute function public.guard_added_attendee();

-- ── Who a player may add ────────────────────────────────────────────────────────────────────────
create or replace function public.can_add_player(p_me uuid, p_target uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select p_me is not null and p_target is not null and p_me <> p_target
    and exists (select 1 from public.profiles where id = p_target)
    and not exists (select 1 from public.chat_silences where user_id = p_target and silenced_user_id = p_me)
    and (
      exists (select 1 from public.friendships where user_id = p_me and friend_id = p_target)
      or exists (
        select 1 from public.event_attendees a
          join public.event_attendees b on b.event_id = a.event_id and b.user_id = p_target and b.status = 'attending'
          join public.events e on e.id = a.event_id
         where a.user_id = p_me and a.status = 'attending'
           and e.event_date < now() and e.event_date > now() - interval '180 days')
    )
$$;
revoke all on function public.can_add_player(uuid, uuid) from public, anon, authenticated;

create or replace function public.notify_added_player(p_event_id uuid, p_user_id uuid, p_by uuid, p_team boolean, p_status text)
returns void
language sql
security definer
set search_path to 'public'
as $$
  insert into public.notifications (user_id, notification_type, title, body, data)
  select p_user_id, 'added_to_game',
         coalesce((select nullif(btrim(first_name), '') from public.profiles where id = p_by), 'A player')
           || case when p_team then ' added you to their team' else ' added you as their +1' end,
         btrim(e.title) || case when p_status = 'attending'
                                then case when p_team then ': you''re in, paid by their team pass.' else ': you''re in.' end
                                else ': you''re on the waitlist.' end,
         jsonb_build_object('event_id', p_event_id, 'deep_link', '/event/' || p_event_id::text)
    from public.events e where e.id = p_event_id
$$;
revoke all on function public.notify_added_player(uuid, uuid, uuid, boolean, text) from public, anon, authenticated;

-- ── A +1 who's on VTeam ─────────────────────────────────────────────────────────────────────────
create or replace function public.add_player_plus_one(p_event_id uuid, p_user_id uuid)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  me uuid := auth.uid();
  e record;
  v_status text;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select id, created_by, event_date, cancelled_at, requires_approval into e from public.events where id = p_event_id;
  if not found then raise exception 'no such game' using errcode = 'P0002'; end if;
  if e.cancelled_at is not null or e.event_date <= now() then raise exception 'the game has started' using errcode = '22023'; end if;
  if not (exists (select 1 from public.event_attendees where event_id = p_event_id and user_id = me and status = 'attending')
          or public.is_event_host_or_cohost(p_event_id)) then
    raise exception 'join the game first' using errcode = '42501';
  end if;
  if exists (select 1 from public.event_payment_links where event_id = p_event_id) then
    raise exception 'on a paid game they join and pay themselves' using errcode = '22023';
  end if;
  if e.requires_approval then raise exception 'this game needs the host''s approval' using errcode = '22023'; end if;
  if not public.can_add_player(me, p_user_id) then
    raise exception 'you can add friends and people you''ve played with' using errcode = '42501';
  end if;
  if exists (select 1 from public.event_attendees where event_id = p_event_id and user_id = p_user_id) then
    raise exception 'they''re already in this game' using errcode = '22023';
  end if;
  perform public.enforce_rate_limit('addplayer:' || me::text, 30, 3600);
  insert into public.event_attendees (event_id, user_id, status, added_by) values (p_event_id, p_user_id, 'attending', me);
  select status into v_status from public.event_attendees where event_id = p_event_id and user_id = p_user_id;
  perform public.notify_added_player(p_event_id, p_user_id, me, false, v_status);
  return v_status;
end;
$$;
revoke all on function public.add_player_plus_one(uuid, uuid) from public, anon;
grant execute on function public.add_player_plus_one(uuid, uuid) to authenticated;

-- ── A team spot filled by a VTeam player ────────────────────────────────────────────────────────
create or replace function public.set_team_spot_player(p_guest_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  me uuid := auth.uid();
  v_event uuid;
  v_hold uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select g.event_id, h.id into v_event, v_hold
    from public.event_guests g join public.event_payment_holds h on h.id = g.pass_hold_id
   where g.id = p_guest_id and h.user_id = me;
  if v_event is null then raise exception 'not your team spot' using errcode = '42501'; end if;
  if exists (select 1 from public.events where id = v_event and (event_date <= now() or cancelled_at is not null)) then
    raise exception 'the game has started' using errcode = '22023';
  end if;
  if not public.can_add_player(me, p_user_id) then
    raise exception 'you can add friends and people you''ve played with' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('event_capacity:' || v_event::text, 0));
  if exists (select 1 from public.event_attendees where event_id = v_event and user_id = p_user_id and status = 'attending') then
    raise exception 'they''re already in this game' using errcode = '22023';
  end if;
  perform public.enforce_rate_limit('addplayer:' || me::text, 30, 3600);
  -- A waitlist place gives way: the team spot is theirs now.
  delete from public.event_attendees where event_id = v_event and user_id = p_user_id;
  -- The spot changes hands: the name goes, the player takes it (the count stays the same).
  delete from public.event_guests where id = p_guest_id;
  insert into public.event_attendees (event_id, user_id, status, added_by, pass_hold_id)
  values (v_event, p_user_id, 'attending', me, v_hold);
  perform public.notify_added_player(v_event, p_user_id, me, true, 'attending');
end;
$$;
revoke all on function public.set_team_spot_player(uuid, uuid) from public, anon;
grant execute on function public.set_team_spot_player(uuid, uuid) to authenticated;

-- ── Take back a player you added (a team spot goes back to the team) ───────────────────────────
create or replace function public.remove_added_player(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  me uuid := auth.uid();
  v_by uuid;
  v_team boolean;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select a.added_by, a.pass_hold_id is not null into v_by, v_team
    from public.event_attendees a
    left join public.event_payment_holds h on h.id = a.pass_hold_id
   where a.event_id = p_event_id and a.user_id = p_user_id and (a.added_by = me or h.user_id = me);
  if not found then raise exception 'you didn''t add this player' using errcode = '42501'; end if;
  if exists (select 1 from public.events where id = p_event_id and (event_date <= now() or cancelled_at is not null)) then
    raise exception 'the game has started' using errcode = '22023';
  end if;
  delete from public.event_attendees where event_id = p_event_id and user_id = p_user_id;
  insert into public.notifications (user_id, notification_type, title, body, data)
  select p_user_id, 'removed_from_game',
         coalesce((select nullif(btrim(first_name), '') from public.profiles where id = me), 'A player') || ' took you off ' || btrim(e.title),
         'You''re no longer in this game. Join it yourself to play.',
         jsonb_build_object('event_id', p_event_id, 'deep_link', '/event/' || p_event_id::text)
    from public.events e where e.id = p_event_id;
end;
$$;
revoke all on function public.remove_added_player(uuid, uuid) from public, anon;
grant execute on function public.remove_added_player(uuid, uuid) to authenticated;

-- ── When a team player leaves, their spot goes back to the team ────────────────────────────────
create or replace function public.return_team_spot()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare h record;
begin
  if OLD.pass_hold_id is null then return OLD; end if;
  select id, user_id, released_at, left_at into h from public.event_payment_holds where id = OLD.pass_hold_id;
  if found and h.released_at is null and h.left_at is null
     and exists (select 1 from public.events where id = OLD.event_id and event_date > now() and cancelled_at is null) then
    insert into public.event_guests (event_id, added_by, first_name, last_name, status, pass_hold_id)
    values (OLD.event_id, h.user_id, 'Open spot', '', 'attending', h.id);
    -- They left on their own: the pass holder hears it, so they can give the spot to someone else.
    if auth.uid() = OLD.user_id then
      insert into public.notifications (user_id, notification_type, title, body, data)
      select h.user_id, 'teammate_left',
             coalesce((select nullif(btrim(first_name), '') from public.profiles where id = OLD.user_id), 'A teammate')
               || ' left your team for ' || btrim(e.title),
             'Their spot is still yours. Give it to someone else from Your team.',
             jsonb_build_object('event_id', OLD.event_id, 'deep_link', '/event/' || OLD.event_id::text)
        from public.events e where e.id = OLD.event_id;
    end if;
  elsif OLD.status = 'attending' then
    -- The team gave up its spots (left, ran out of time, or the game was called off).
    insert into public.notifications (user_id, notification_type, title, body, data)
    select OLD.user_id, 'removed_from_game', btrim(e.title) || ': your team''s spots were given up',
           'The team pass you were on no longer has spots in this game. Join it yourself to play.',
           jsonb_build_object('event_id', OLD.event_id, 'deep_link', '/event/' || OLD.event_id::text)
      from public.events e where e.id = OLD.event_id and e.cancelled_at is null;
  end if;
  return OLD;
end;
$$;
create trigger trg_event_attendees_return_team_spot
  after delete on public.event_attendees
  for each row execute function public.return_team_spot();

-- An unpaid team given up: its named spots and its players go with it.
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
  delete from public.event_attendees a
   using public.event_payment_holds h
   where a.pass_hold_id = h.id and h.event_id = OLD.event_id and h.user_id = OLD.user_id and h.paid_at is null;
  return OLD;
end;
$$;

-- ── Team players never get a payment hold of their own ─────────────────────────────────────────
create or replace function public.start_payment_hold()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if NEW.status is distinct from 'attending' then return NEW; end if;
  if TG_OP = 'UPDATE' and OLD.status = 'attending' then return NEW; end if;
  if not exists (select 1 from public.event_payment_links l where l.event_id = NEW.event_id) then return NEW; end if;
  -- A team spot is paid by the team pass.
  if NEW.pass_hold_id is not null then return NEW; end if;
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
$$;

-- ── Time ran out: the team's players go too ─────────────────────────────────────────────────────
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
    delete from public.event_attendees where pass_hold_id = h.id;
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

-- ── A late team payment: open spots for whatever isn't already a name or a player ──────────────
create or replace function public.admit_paid_player(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_max integer; v_taken integer; v_hold uuid; v_spots integer; v_filled integer; i integer;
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
    -- A team pass paid after its hold ran out: its teammate spots come back, open to fill.
    if v_hold is not null and v_spots > 1 then
      v_filled := (select count(*) from public.event_guests where pass_hold_id = v_hold)
                + (select count(*) from public.event_attendees where pass_hold_id = v_hold);
      for i in v_filled + 1 .. v_spots - 1 loop
        insert into public.event_guests (event_id, added_by, first_name, last_name, status, pass_hold_id)
        values (p_event_id, p_user_id, 'Open spot', '', 'attending', v_hold);
      end loop;
    end if;
  end if;
  -- Paid shows where it always has: the host's Paid pills on People, the player's own row.
  insert into public.event_payments (event_id, user_id) values (p_event_id, p_user_id) on conflict do nothing;
end;
$$;

-- ── A team pass with open spots: remind the pass holder 24 hours and 3 hours before ───────────
-- Open spots stay the team's to the end (Bryan, Dec 5 2026): nothing is given away, the pass
-- holder is nudged to fill them. 0: not reminded, 1: the 24-hour one sent, 2: the 3-hour one too.
alter table public.event_payment_holds add column spots_reminded smallint not null default 0;

create or replace function public.remind_open_team_spots()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare n integer;
begin
  with due as (
    select h.id, h.user_id, h.event_id, e.title, e.event_date,
           (select count(*) from public.event_guests g where g.pass_hold_id = h.id and g.first_name = 'Open spot') as open_spots,
           case when e.event_date <= now() + interval '3 hours' then 2 else 1 end as stage
      from public.event_payment_holds h join public.events e on e.id = h.event_id
     where h.paid_at is not null and h.spots > 1 and e.cancelled_at is null
       and e.event_date > now() and e.event_date <= now() + interval '24 hours'
       and h.spots_reminded < case when e.event_date <= now() + interval '3 hours' then 2 else 1 end
  ), marked as (
    update public.event_payment_holds h set spots_reminded = d.stage
      from due d where h.id = d.id
    returning h.id
  )
  insert into public.notifications (user_id, notification_type, title, body, data)
  select d.user_id, 'team_spots_open',
         d.open_spots || case when d.open_spots = 1 then ' open spot' else ' open spots' end || ' on your team',
         btrim(d.title) || case when d.stage = 2 then ' starts in a few hours.' else ' is tomorrow.' end
           || ' Add teammates from Your team before it starts.',
         jsonb_build_object('event_id', d.event_id, 'deep_link', '/event/' || d.event_id::text)
    from due d
   where d.open_spots > 0 and d.id in (select id from marked);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.remind_open_team_spots() from public, anon, authenticated;

-- The payment-holds job (every minute) already runs this; it now checks team spots too.
create or replace function public.remind_payment_holds()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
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
  perform public.remind_open_team_spots();
  return n;
end;
$$;

-- ── The four new notification types ──────────────────────────────────────────────────────────────
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check check (
  notification_type = any (array[
    'event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'tournament_team_invite', 'tournament_join_request', 'tournament_join_accepted', 'tournament_join_declined', 'tournament_free_agent_assigned', 'tournament_mention', 'chat_mention', 'event_reminder', 'late_dropout', 'friend_request', 'friend_accepted', 'bring_item_uncovered', 'report_resolved', 'moderation_warning', 'new_game', 'club_poll', 'tournament_updated', 'payment_hold', 'refund_request', 'refund_resolved', 'added_to_game', 'removed_from_game', 'teammate_left', 'team_spots_open'
  ])
);

select public.note_migration('20261205230000_player_plus_ones.sql');
