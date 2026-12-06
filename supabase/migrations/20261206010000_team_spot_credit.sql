-- The pass holder chooses (Bryan, Dec 5 2026). A teammate who leaves gives the spot back to the team,
-- as before #536's last change; then, 24+ hours before an open play game, the pass holder can give
-- it to someone else or turn it into an open play credit. Any empty spot on a paid team pass can be
-- turned into credit the same way (a team that bought more spots than it filled). An empty spot
-- left alone stays the team's, with the usual reminders.

create or replace function public.return_team_spot()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare h record; e record; v_name text; v_can_credit boolean;
begin
  if OLD.pass_hold_id is null then return OLD; end if;
  select id, user_id, released_at, left_at, paid_at into h from public.event_payment_holds where id = OLD.pass_hold_id;
  select id, title, event_date, cancelled_at into e from public.events where id = OLD.event_id;
  if h.id is not null and h.released_at is null and h.left_at is null
     and e.event_date > now() and e.cancelled_at is null then
    -- The spot stays the team's: the pass holder gives it to someone else, or (24+ hours out, open
    -- play, paid) takes a credit for it with credit_team_spot.
    insert into public.event_guests (event_id, added_by, first_name, last_name, status, pass_hold_id)
    values (OLD.event_id, h.user_id, 'Open spot', '', 'attending', h.id);
    if auth.uid() = OLD.user_id then
      v_name := coalesce((select nullif(btrim(first_name), '') from public.profiles where id = OLD.user_id), 'A teammate');
      v_can_credit := h.paid_at is not null and not public.event_is_tournament(OLD.event_id)
        and e.event_date - now() >= make_interval(hours => public.payment_refund_cutoff_hours());
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (h.user_id, 'teammate_left', v_name || ' left your team for ' || btrim(e.title),
              case when v_can_credit then 'Give their spot to someone, or take an open play credit for it.'
                   else 'Their spot is still yours. Give it to someone else from Your team.' end,
              jsonb_build_object('event_id', OLD.event_id, 'deep_link', '/event/' || OLD.event_id::text));
    end if;
  elsif OLD.status = 'attending' then
    -- The team gave up its spots (left, ran out of time, or the game was called off).
    insert into public.notifications (user_id, notification_type, title, body, data)
    select OLD.user_id, 'removed_from_game', btrim(ev.title) || ': your team''s spots were given up',
           'The team pass you were on no longer has spots in this game. Join it yourself to play.',
           jsonb_build_object('event_id', OLD.event_id, 'deep_link', '/event/' || OLD.event_id::text)
      from public.events ev where ev.id = OLD.event_id and ev.cancelled_at is null;
  end if;
  return OLD;
end;
$$;

-- ── The pass holder turns an empty team spot into an open play credit ───────────────────────────
create or replace function public.credit_team_spot(p_guest_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  me uuid := auth.uid();
  g record;
  h record;
  e record;
  v_store uuid;
  next_up uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select id, event_id, pass_hold_id, first_name into g from public.event_guests where id = p_guest_id;
  select * into h from public.event_payment_holds where id = g.pass_hold_id for update;
  if g.id is null or h.id is null or h.user_id <> me then raise exception 'not your team spot' using errcode = '42501'; end if;
  if g.first_name is distinct from 'Open spot' then raise exception 'only an empty spot turns into credit' using errcode = '22023'; end if;
  if h.paid_at is null then raise exception 'pay for the team first' using errcode = '22023'; end if;
  if h.spots <= 1 then raise exception 'no team spots left' using errcode = '22023'; end if;
  select id, event_date, cancelled_at into e from public.events where id = g.event_id;
  if e.cancelled_at is not null or e.event_date <= now() then raise exception 'the game has started' using errcode = '22023'; end if;
  if public.event_is_tournament(g.event_id) then raise exception 'tournament refunds go through the organizer' using errcode = '22023'; end if;
  if e.event_date - now() < make_interval(hours => public.payment_refund_cutoff_hours()) then
    raise exception 'too late for credit' using errcode = '22023';
  end if;
  select store_id into v_store from public.event_payment_links where event_id = g.event_id;
  if v_store is null then raise exception 'nothing paid for this game' using errcode = 'P0002'; end if;
  perform public.enforce_rate_limit('teamcredit:' || me::text, 30, 3600);

  perform pg_advisory_xact_lock(hashtextextended('event_capacity:' || g.event_id::text, 0));
  delete from public.event_guests where id = g.id;
  update public.event_payment_holds set spots = spots - 1 where id = h.id;
  insert into public.payment_credits (user_id, store_id, spots, reason, event_id)
  values (me, v_store, 1, 'left_early', g.event_id);
  -- The spot is the game's again: the oldest waitlisted player moves up.
  select a.user_id into next_up from public.event_attendees a
   where a.event_id = g.event_id and a.status = 'waitlisted'
   order by a.joined_at nulls last, a.user_id limit 1;
  if next_up is not null then
    update public.event_attendees set status = 'attending' where event_id = g.event_id and user_id = next_up;
  end if;
  return 1;
end;
$$;
revoke all on function public.credit_team_spot(uuid) from public, anon;
grant execute on function public.credit_team_spot(uuid) to authenticated;

select public.note_migration('20261206010000_team_spot_credit.sql');
