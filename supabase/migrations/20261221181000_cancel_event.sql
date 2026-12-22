-- Calling off a game tells its players and settles what they paid.
-- "Delete game" erased the row: nobody was told, and paid spots went with no credit or refund request.
-- Now (rules in supabase/tests/cancel_game.test.sql):
--   * anyone else is on the game (playing, waitlisted, asked to join, a co-host, their +1, a payment
--     held or made): it is cancelled. The row stays, players are told, and the existing trigger
--     settles paid spots (an open play credit; a refund request for a tournament).
--   * nobody else is on it: it is deleted.
--   * it has started and others are on it: refused. It is in their history (games played, points,
--     cheers), and a "cancelled" notice or a credit for a game they played would be wrong.
-- The rule sits on the row itself, so app builds that still send a plain DELETE follow it too. Only a
-- player's own request is changed: account deletion, cascades, the service role and the SQL editor
-- delete as before.

-- ── Is anyone but p_me on this game? ─────────────────────────────────────────
create or replace function public.event_has_others(p_event_id uuid, p_me uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (select 1 from public.events e where e.id = p_event_id and e.created_by <> p_me)
      or exists (select 1 from public.event_attendees a where a.event_id = p_event_id and a.user_id <> p_me)
      or exists (select 1 from public.event_guests g where g.event_id = p_event_id and g.added_by <> p_me)
      or exists (select 1 from public.event_cohosts c where c.event_id = p_event_id and c.user_id <> p_me)
      or exists (select 1 from public.event_payment_holds h where h.event_id = p_event_id and h.user_id <> p_me)
      or exists (select 1 from public.event_payments p where p.event_id = p_event_id and p.user_id <> p_me)
      or exists (select 1 from public.payment_credits k where k.event_id = p_event_id and k.user_id <> p_me)
      or exists (select 1 from public.payment_refund_requests r where r.event_id = p_event_id and r.user_id <> p_me)
      or exists (select 1 from public.cheers c where c.event_id = p_event_id and (c.giver_id <> p_me or c.receiver_id <> p_me))
      or exists (select 1 from public.point_events p where p.event_id = p_event_id and p.user_id <> p_me)
$$;
revoke all on function public.event_has_others(uuid, uuid) from public, anon, authenticated;

-- ── A player's DELETE cancels when others are on the game ────────────────────
create or replace function public.cancel_instead_of_delete()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  -- Depth 1 is the request itself; deeper is a cascade, which must go through. The role is the
  -- request's own (security definer changes current_user, not this).
  if pg_trigger_depth() > 1
     or coalesce(current_setting('role', true), 'none') not in ('authenticated', 'anon')
     or auth.uid() is null
     or not public.event_has_others(OLD.id, auth.uid()) then
    return OLD;
  end if;
  if OLD.cancelled_at is null then
    -- events.event_date is a timestamp without time zone holding UTC.
    if OLD.event_date <= (now() at time zone 'utc') then
      raise exception 'This game has started, so it stays in its players'' history.' using errcode = '22023';
    end if;
    update public.events set cancelled_at = now() where id = OLD.id and cancelled_at is null;
  end if;
  return null;   -- the row stays
end;
$$;
revoke all on function public.cancel_instead_of_delete() from public, anon, authenticated;
create trigger trg_events_cancel_instead_of_delete
  before delete on public.events
  for each row execute function public.cancel_instead_of_delete();

-- ── What the app calls ───────────────────────────────────────────────────────
/**
 * Call off a game: 'cancelled' (others were on it: kept, they're told, paid spots settled) or 'deleted'
 * (nobody else was). Calling it again answers 'cancelled' and does nothing more. Security invoker on
 * purpose: the DELETE policy on events decides who may, as it always has.
 */
create or replace function public.cancel_event(p_event_id uuid)
returns text
language plpgsql
security invoker
set search_path to ''
as $$
declare v_cancelled timestamptz;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  perform 1 from public.events where id = p_event_id;
  if not found then raise exception 'no such game' using errcode = 'P0002'; end if;
  delete from public.events where id = p_event_id;
  select cancelled_at into v_cancelled from public.events where id = p_event_id;
  if not found then return 'deleted'; end if;
  if v_cancelled is null then raise exception 'only the host can cancel this game' using errcode = '42501'; end if;
  return 'cancelled';
end;
$$;
revoke all on function public.cancel_event(uuid) from public, anon;
grant execute on function public.cancel_event(uuid) to authenticated;

-- ── Everyone on a cancelled game hears it, not only the players who were in ──
create or replace function public.notify_on_event_material_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  became_cancelled boolean;
  material_else boolean;
  notif_type text;
  notif_title text;
  notif_body text;
  changed jsonb := '[]'::jsonb;
begin
  became_cancelled := NEW.cancelled_at is not null and OLD.cancelled_at is null;

  if OLD.title is distinct from NEW.title then changed := changed || '["title"]'; end if;
  if OLD.event_date is distinct from NEW.event_date then changed := changed || '["time"]'; end if;
  if OLD.location is distinct from NEW.location then changed := changed || '["location"]'; end if;
  if OLD.max_attendees is distinct from NEW.max_attendees then changed := changed || '["spots"]'; end if;
  if OLD.duration_minutes is distinct from NEW.duration_minutes then changed := changed || '["length"]'; end if;
  material_else := jsonb_array_length(changed) > 0;

  if became_cancelled then
    notif_type := 'event_cancelled';
    notif_title := coalesce(NEW.title, 'Event') || ' cancelled';
    notif_body := 'This event was cancelled by the host.';

    insert into public.notifications (user_id, notification_type, title, body, data)
    select r.user_id, notif_type, notif_title, notif_body,
           jsonb_build_object('event_id', NEW.id, 'deep_link', '/event/' || NEW.id::text)
    from (
      -- Playing, waiting for a spot, or waiting for the host's answer
      select ea.user_id from public.event_attendees ea
       where ea.event_id = NEW.id and ea.status in ('attending', 'waitlisted', 'requested')
      union
      -- Bringing a +1
      select g.added_by from public.event_guests g where g.event_id = NEW.id
      union
      select c.user_id from public.event_cohosts c where c.event_id = NEW.id
      union
      -- The host, when a co-host called it off
      select NEW.created_by where auth.uid() is not null
    ) r
    where r.user_id is not null
      and r.user_id is distinct from auth.uid()
      and public.notification_pref_enabled(r.user_id, 'in_app', notif_type);
    return NEW;
  elsif not material_else then
    return NEW;
  end if;

  notif_type := 'event_material_change';
  notif_title := coalesce(NEW.title, 'Event') || ' changed';

  insert into public.notifications as n
    (user_id, notification_type, title, body, data, group_key, group_count, last_activity_at)
  select
    ea.user_id,
    notif_type,
    notif_title,
    'Changed: ' || (select string_agg(x, ', ') from jsonb_array_elements_text(changed) as x) || '. Open the event to see what''s new.',
    jsonb_build_object('event_id', NEW.id, 'deep_link', '/event/' || NEW.id::text, 'changed', changed),
    'event_change:' || NEW.id::text,
    1,
    now()
  from public.event_attendees ea
  where ea.event_id = NEW.id
    and ea.status = 'attending'
    and ea.user_id is distinct from auth.uid()
    and public.notification_pref_enabled(ea.user_id, 'in_app', notif_type)
  on conflict (user_id, group_key) where read_at is null and group_key is not null
  do update set
    group_count = n.group_count + 1,
    last_activity_at = now(),
    title = excluded.title,
    data = n.data || jsonb_build_object('changed',
      (select coalesce(jsonb_agg(distinct x), '[]'::jsonb)
         from jsonb_array_elements_text(coalesce(n.data->'changed', '[]'::jsonb) || (excluded.data->'changed')) as x)),
    body = 'Changed: ' ||
      (select string_agg(distinct x, ', ')
         from jsonb_array_elements_text(coalesce(n.data->'changed', '[]'::jsonb) || (excluded.data->'changed')) as x)
      || ' (' || (n.group_count + 1)::text || ' updates). Open the event to see what''s new.';

  return NEW;
end;
$function$;

-- ── Nobody joins a cancelled game ────────────────────────────────────────────
create or replace function public.refuse_cancelled_game()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare v_cancelled timestamptz;
begin
  if coalesce(current_setting('role', true), 'none') not in ('authenticated', 'anon') then return NEW; end if;
  -- The lock the foreign key takes anyway, taken before the check: a join that races the host's
  -- cancel waits for it and then sees it.
  select cancelled_at into v_cancelled from public.events where id = NEW.event_id for key share;
  if v_cancelled is not null then
    raise exception 'This game was cancelled.' using errcode = '22023';
  end if;
  return NEW;
end;
$$;
revoke all on function public.refuse_cancelled_game() from public, anon, authenticated;
create trigger trg_event_attendees_not_cancelled
  before insert on public.event_attendees
  for each row execute function public.refuse_cancelled_game();
create trigger trg_event_guests_not_cancelled
  before insert on public.event_guests
  for each row execute function public.refuse_cancelled_game();

select public.note_migration('20261221181000_cancel_event.sql');
