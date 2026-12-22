-- Undo: a host's DELETE erases the game again, and only attending players hear about a cancel.
drop trigger if exists trg_event_guests_not_cancelled on public.event_guests;
drop trigger if exists trg_event_attendees_not_cancelled on public.event_attendees;
drop function if exists public.refuse_cancelled_game();
drop function if exists public.cancel_event(uuid);
drop trigger if exists trg_events_cancel_instead_of_delete on public.events;
drop function if exists public.cancel_instead_of_delete();
drop function if exists public.event_has_others(uuid, uuid);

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
    select ea.user_id, notif_type, notif_title, notif_body,
           jsonb_build_object('event_id', NEW.id, 'deep_link', '/event/' || NEW.id::text)
    from public.event_attendees ea
    where ea.event_id = NEW.id
      and ea.status = 'attending'
      and ea.user_id is distinct from auth.uid()
      and public.notification_pref_enabled(ea.user_id, 'in_app', notif_type);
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

select public.unnote_migration('20261221181000_cancel_event.sql');
