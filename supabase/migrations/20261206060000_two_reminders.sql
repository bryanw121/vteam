-- Two game reminders by default: the day before and 2 hours before (Bryan, Dec 5 2026).
--
-- 1. user_settings.reminder_leads: the lead times (minutes) a player is reminded at, any of
--    60, 120, 1440; empty means no reminders. Default {1440,120}. Players on the old default
--    (reminder_lead_minutes = 120) move to the new default; a deliberate 60 or 1440 is kept.
--    reminder_lead_minutes stays (installed app builds still read and write it) and is kept in
--    step by a trigger both ways: an old build's write becomes a one-item list, and a new
--    list sets it to its smallest lead.
-- 2. event_reminder_sent: one row per (event, player, lead) reminded, so each lead is sent
--    once. event_reminder_log (one row per event and player) is no longer written; a row
--    there from before this change counts as every lead already sent for that game.
-- 3. send_event_reminders(): one reminder when a lead comes due. If several are due at once
--    (a late join is already excluded; a delayed run is not), one reminder goes out and every
--    due lead is logged.

alter table public.user_settings
  add column if not exists reminder_leads integer[] not null default '{1440,120}'
  constraint user_settings_reminder_leads_check
    check (reminder_leads <@ array[60, 120, 1440] and cardinality(reminder_leads) <= 3);

comment on column public.user_settings.reminder_leads is
  'Minutes before a game to remind the player (any of 60, 120, 1440; empty = none). Default the day before and 2 hours before. reminder_lead_minutes mirrors the smallest for older app builds.';

update public.user_settings
   set reminder_leads = case when reminder_lead_minutes = 120 then '{1440,120}'::integer[]
                             else array[reminder_lead_minutes] end;

create or replace function public.sync_reminder_leads()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if tg_op = 'INSERT' then
    -- An older build sets only the single lead; anything but the old default becomes the list.
    if new.reminder_leads = '{1440,120}'::integer[] and new.reminder_lead_minutes <> 120 then
      new.reminder_leads := array[new.reminder_lead_minutes];
    end if;
  elsif new.reminder_leads is not distinct from old.reminder_leads
    and new.reminder_lead_minutes is distinct from old.reminder_lead_minutes then
    -- An older build changed the single lead.
    new.reminder_leads := array[new.reminder_lead_minutes];
  end if;
  -- The single lead mirrors the smallest in the list (older builds show it); 120 when the list is empty.
  new.reminder_lead_minutes := coalesce((select min(x) from unnest(new.reminder_leads) x), 120);
  return new;
end;
$$;

drop trigger if exists user_settings_sync_reminder_leads on public.user_settings;
create trigger user_settings_sync_reminder_leads
  before insert or update of reminder_leads, reminder_lead_minutes on public.user_settings
  for each row execute function public.sync_reminder_leads();

create table if not exists public.event_reminder_sent (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  lead_minutes integer not null,
  sent_at timestamptz not null default now(),
  primary key (event_id, user_id, lead_minutes)
);
create index if not exists event_reminder_sent_user_id_idx on public.event_reminder_sent (user_id);
comment on table public.event_reminder_sent is
  'Service-only: which game reminders (by lead time) each player has been sent, so each goes out once.';
alter table public.event_reminder_sent enable row level security;
revoke all on table public.event_reminder_sent from anon, authenticated;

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
  with due_leads as (
    select ea.event_id, ea.user_id, l.lead_minutes,
           exists (select 1 from public.event_reminder_log r where r.event_id = ea.event_id and r.user_id = ea.user_id) as before_change
    from public.event_attendees ea
    join public.events e on e.id = ea.event_id
    left join public.user_settings us on us.user_id = ea.user_id
    cross join lateral unnest(coalesce(us.reminder_leads, '{1440,120}'::integer[])) as l(lead_minutes)
    where ea.status = 'attending'
      and e.cancelled_at is null
      and e.event_date > (now() at time zone 'UTC')
      and e.event_date <= (now() at time zone 'UTC') + interval '1 day'
      and (e.event_date at time zone 'UTC') <= now() + make_interval(mins => l.lead_minutes)
      -- Joined before this lead's window opened: no reminder right after joining.
      and coalesce(ea.joined_at at time zone 'UTC', '-infinity'::timestamptz)
          <= (e.event_date at time zone 'UTC') - make_interval(mins => l.lead_minutes)
      and not exists (
        select 1 from public.event_reminder_sent s
         where s.event_id = ea.event_id and s.user_id = ea.user_id and s.lead_minutes = l.lead_minutes
      )
      and public.notification_pref_enabled(ea.user_id, 'in_app', 'event_reminder')
  ),
  logged as (
    insert into public.event_reminder_sent (event_id, user_id, lead_minutes)
    select event_id, user_id, lead_minutes from due_leads
    on conflict do nothing
    returning event_id, user_id
  ),
  -- One reminder per game and player per run, and none for a game reminded before this change.
  due as (
    select distinct d.event_id, d.user_id, e.title, e.location, (e.event_date at time zone 'UTC') as starts_at
      from due_leads d
      join (select distinct event_id, user_id from logged) g on g.event_id = d.event_id and g.user_id = d.user_id
      join public.events e on e.id = d.event_id
     where not d.before_change
  )
  insert into public.notifications (user_id, notification_type, title, body, data)
  select d.user_id, 'event_reminder', t.title,
         t.body || coalesce(' · You''re bringing: ' || b.labels, ''),
         jsonb_build_object('event_id', d.event_id, 'deep_link', '/event/' || d.event_id::text)
  from due d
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

select public.note_migration('20261206060000_two_reminders.sql');
