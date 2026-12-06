-- A teammate who leaves a paid team early gives the pass holder a credit (Bryan, Dec 5 2026).
-- When a player on someone's paid team pass leaves on their own 24+ hours before an open play game,
-- the pass holder gets an open play credit for that spot (one payment_credits row, reason
-- 'left_early'), the pass covers one spot fewer, and the oldest waitlisted player moves up.
-- Inside 24 hours, for tournaments, and when the pass holder takes a player off, the spot stays the
-- team's as before.

create or replace function public.return_team_spot()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  h record;
  e record;
  v_store uuid;
  v_name text;
  next_up uuid;
begin
  if OLD.pass_hold_id is null then return OLD; end if;
  select id, user_id, released_at, left_at, paid_at, spots into h from public.event_payment_holds where id = OLD.pass_hold_id;
  select id, title, event_date, cancelled_at into e from public.events where id = OLD.event_id;
  if found and h.id is not null and h.released_at is null and h.left_at is null
     and e.event_date > now() and e.cancelled_at is null then
    v_name := coalesce((select nullif(btrim(first_name), '') from public.profiles where id = OLD.user_id), 'A teammate');
    select store_id into v_store from public.event_payment_links where event_id = OLD.event_id;
    -- A teammate left on their own, 24+ hours out, from a paid team (Bryan, Dec 5 2026): the pass
    -- holder gets an open play credit for that spot, and the spot goes to the waitlist.
    if auth.uid() = OLD.user_id and h.paid_at is not null and h.spots > 1 and v_store is not null
       and not public.event_is_tournament(OLD.event_id)
       and e.event_date - now() >= make_interval(hours => public.payment_refund_cutoff_hours()) then
      insert into public.payment_credits (user_id, store_id, spots, reason, event_id)
      values (h.user_id, v_store, 1, 'left_early', OLD.event_id);
      update public.event_payment_holds set spots = spots - 1 where id = h.id;
      perform pg_advisory_xact_lock(hashtextextended('event_capacity:' || OLD.event_id::text, 0));
      select a.user_id into next_up from public.event_attendees a
       where a.event_id = OLD.event_id and a.status = 'waitlisted'
       order by a.joined_at nulls last, a.user_id limit 1;
      if next_up is not null then
        update public.event_attendees set status = 'attending' where event_id = OLD.event_id and user_id = next_up;
      end if;
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (h.user_id, 'teammate_left', v_name || ' left your team for ' || btrim(e.title),
              'You have an open play credit for their spot.',
              jsonb_build_object('event_id', OLD.event_id, 'deep_link', '/event/' || OLD.event_id::text));
      return OLD;
    end if;
    -- Otherwise the spot stays the team's.
    insert into public.event_guests (event_id, added_by, first_name, last_name, status, pass_hold_id)
    values (OLD.event_id, h.user_id, 'Open spot', '', 'attending', h.id);
    -- They left on their own: the pass holder hears it, so they can give the spot to someone else.
    if auth.uid() = OLD.user_id then
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (h.user_id, 'teammate_left', v_name || ' left your team for ' || btrim(e.title),
              'Their spot is still yours. Give it to someone else from Your team.',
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

select public.note_migration('20261205240000_teammate_leave_credit.sql');
