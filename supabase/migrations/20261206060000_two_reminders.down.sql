-- Undo 20261206060000_two_reminders.sql: back to one reminder lead per player.
create or replace function public.send_event_reminders()
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  sent integer;
  alerted integer;
begin
  with due as (
    select ea.event_id, ea.user_id, e.title, e.location, (e.event_date at time zone 'UTC') as starts_at
    from public.event_attendees ea
    join public.events e on e.id = ea.event_id
    left join public.user_settings us on us.user_id = ea.user_id
    cross join lateral (select make_interval(mins => coalesce(us.reminder_lead_minutes, 120)) as lead) l
    where ea.status = 'attending'
      and e.cancelled_at is null
      and e.event_date > (now() at time zone 'UTC')
      and e.event_date <= (now() at time zone 'UTC') + interval '1 day'
      and (e.event_date at time zone 'UTC') <= now() + l.lead
      -- Joined before the window opened: no reminder right after joining.
      and coalesce(ea.joined_at at time zone 'UTC', '-infinity'::timestamptz) <= (e.event_date at time zone 'UTC') - l.lead
      and not exists (
        select 1 from public.event_reminder_log r where r.event_id = ea.event_id and r.user_id = ea.user_id
      )
      and public.notification_pref_enabled(ea.user_id, 'in_app', 'event_reminder')
  ),
  logged as (
    insert into public.event_reminder_log (event_id, user_id)
    select event_id, user_id from due
    on conflict do nothing
    returning event_id, user_id
  )
  insert into public.notifications (user_id, notification_type, title, body, data)
  select d.user_id, 'event_reminder', t.title,
         t.body || coalesce(' · You''re bringing: ' || b.labels, ''),
         jsonb_build_object('event_id', d.event_id, 'deep_link', '/event/' || d.event_id::text)
  from due d
  join logged g on g.event_id = d.event_id and g.user_id = d.user_id
  cross join lateral public.event_reminder_text(d.title, d.location, d.starts_at, now()) t
  left join lateral (
    select string_agg(i.label, ', ' order by i.position) as labels
      from public.event_bring_claims c
      join public.event_bring_items i on i.id = c.item_id
     where c.event_id = d.event_id and c.user_id = d.user_id
  ) b on true;

  get diagnostics sent = row_count;

  -- Hosts and co-hosts: a required item nobody is bringing, 3 hours or less before start. Once per event.
  with uncovered as (
    select e.id as event_id, e.title, e.location, (e.event_date at time zone 'UTC') as starts_at, e.created_by,
           string_agg(i.label, ', ' order by i.position) as labels
      from public.events e
      join public.event_bring_items i on i.event_id = e.id and i.required
     where e.cancelled_at is null
       and e.event_date > (now() at time zone 'UTC')
       and e.event_date <= (now() at time zone 'UTC') + interval '3 hours'
       and not exists (select 1 from public.event_bring_claims c where c.item_id = i.id)
       and not exists (select 1 from public.event_bring_alert_log a where a.event_id = e.id)
     group by e.id
  ),
  logged as (
    insert into public.event_bring_alert_log (event_id)
    select event_id from uncovered
    on conflict do nothing
    returning event_id
  ),
  recipients as (
    select u.event_id, u.created_by as user_id from uncovered u join logged g on g.event_id = u.event_id
    union
    select u.event_id, c.user_id from uncovered u join logged g on g.event_id = u.event_id
      join public.event_cohosts c on c.event_id = u.event_id
  )
  insert into public.notifications (user_id, notification_type, title, body, data)
  select r.user_id, 'bring_item_uncovered', 'Still needed: ' || u.labels,
         coalesce(nullif(btrim(u.title), ''), 'Your event') || ' · ' || t.body || ' · Nobody has said they''ll bring it.',
         jsonb_build_object('event_id', u.event_id, 'deep_link', '/event/' || u.event_id::text)
  from recipients r
  join uncovered u on u.event_id = r.event_id
  cross join lateral public.event_reminder_text(u.title, u.location, u.starts_at, now()) t
  where r.user_id is not null
    and public.notification_pref_enabled(r.user_id, 'in_app', 'bring_item_uncovered');

  get diagnostics alerted = row_count;
  return sent + alerted;
end;
$function$;

drop table if exists public.event_reminder_sent;
drop trigger if exists user_settings_sync_reminder_leads on public.user_settings;
drop function if exists public.sync_reminder_leads();
alter table public.user_settings drop column if exists reminder_leads;

select public.unnote_migration('20261206060000_two_reminders.sql');
