-- Badges are awarded on the server (#489, Dec 4 2026).
-- Since August no player had received a badge: the app inserted user_badges rows itself, and
-- user_badges has no INSERT policy, so every award was refused (403) and dropped silently.
-- The UPDATE policy also let a player change any column of their own rows, tier included, so a
-- player could give themselves every top tier.
-- Now: award_badges_for() works out a player's stats here and writes the rows; players call
-- award_my_badges() (their own only); the client may only change how a badge is displayed.
-- Thresholds and labels mirror constants/badges.ts (__tests__/badgeServerSync.test.ts checks).
-- Guards: supabase/tests/badges.test.sql, __tests__/clientWrites.test.ts.
-- contract: the revoked privileges (insert, delete, truncate, update of anything but the display
-- columns) were never usable by the deployed app: RLS refused its inserts, and it updates only
-- display_order and display_tier, which stay granted.

create or replace function public.badge_tiers()
returns table (badge_type text, stat text, tier int, threshold int, label text, description text)
language sql
immutable
set search_path = ''
as $$
  values
    ('event_attendee', 'events_attended_past', 1, 1, 'Newcomer', 'Attend events'),
    ('event_attendee', 'events_attended_past', 2, 5, 'Regular', 'Attend events'),
    ('event_attendee', 'events_attended_past', 3, 10, 'Veteran', 'Attend events'),
    ('event_attendee', 'events_attended_past', 4, 25, 'Elite', 'Attend events'),
    ('event_attendee', 'events_attended_past', 5, 100, 'Legend', 'Attend events'),
    ('event_host', 'events_hosted_past', 1, 1, 'Host', 'Host events'),
    ('event_host', 'events_hosted_past', 2, 5, 'Organizer', 'Host events'),
    ('event_host', 'events_hosted_past', 3, 25, 'Head Honcho', 'Host events'),
    ('cheers_received', 'cheers_received_total', 1, 10, 'Rising Star', 'Receive cheers from other players'),
    ('cheers_received', 'cheers_received_total', 2, 50, 'Fan Favorite', 'Receive cheers from other players'),
    ('cheers_received', 'cheers_received_total', 3, 150, 'Main Character', 'Receive cheers from other players'),
    ('cheers_given', 'cheers_given_events', 1, 5, 'Supportive', 'Give cheers to other players'),
    ('cheers_given', 'cheers_given_events', 2, 20, 'Team Spirit', 'Give cheers to other players'),
    ('cheers_given', 'cheers_given_events', 3, 50, 'MVP Supporter', 'Give cheers to other players'),
    ('spike_cheer', 'spike_cheers', 1, 5, 'Spiker', 'Receive spiking cheers'),
    ('spike_cheer', 'spike_cheers', 2, 15, 'Bouncer', 'Receive spiking cheers'),
    ('spike_cheer', 'spike_cheers', 3, 30, 'Nuke', 'Receive spiking cheers'),
    ('serve_cheer', 'serve_cheers', 1, 5, 'Server', 'Receive serving cheers'),
    ('serve_cheer', 'serve_cheers', 2, 15, 'Ace', 'Receive serving cheers'),
    ('serve_cheer', 'serve_cheers', 3, 30, 'Miya Atsumu', 'Receive serving cheers'),
    ('block_cheer', 'block_cheers', 1, 5, 'Blocker', 'Receive blocking cheers'),
    ('block_cheer', 'block_cheers', 2, 15, 'Wall', 'Receive blocking cheers'),
    ('block_cheer', 'block_cheers', 3, 30, 'Iron Wall', 'Receive blocking cheers'),
    ('set_cheer', 'set_cheers', 1, 5, 'Setter', 'Receive setting cheers'),
    ('set_cheer', 'set_cheers', 2, 15, 'Floor General', 'Receive setting cheers'),
    ('set_cheer', 'set_cheers', 3, 30, 'Maestro', 'Receive setting cheers'),
    ('dig_pass_cheer', 'dig_pass_cheers', 1, 5, 'Digger', 'Receive digging and passing cheers'),
    ('dig_pass_cheer', 'dig_pass_cheers', 2, 15, 'Back Row Specialist', 'Receive digging and passing cheers'),
    ('dig_pass_cheer', 'dig_pass_cheers', 3, 30, 'Libero', 'Receive digging and passing cheers'),
    ('communication_cheer', 'communication_cheers', 1, 5, 'Team Player', 'Receive communication cheers'),
    ('communication_cheer', 'communication_cheers', 2, 15, 'Shot Caller', 'Receive communication cheers'),
    ('communication_cheer', 'communication_cheers', 3, 30, 'The Coach', 'Receive communication cheers'),
    ('beta_tester', 'beta_active', 1, 1, 'Beta Tester', 'Participated in the app beta'),
    ('tournament_director', 'tournament_hosted', 1, 1, 'Tournament Director', 'Host a tournament'),
    ('profile_complete', 'profile_complete', 1, 1, 'Profile Complete', 'Fill out your full profile')
    -- vex_spirit is granted by hand (VEX_MEMBER_ACTIVE is false), never by this function.
$$;

/** One player's badge stats, counted the way utils/badges.ts collectBadgeStats did. */
create or replace function public.badge_stats(p_user uuid)
returns table (stat text, value int)
language sql
stable
security definer
set search_path = ''
as $$
  with cheers_in as (
    select c.cheer_type from public.cheers c where c.receiver_id = p_user
  ), hosted as (
    select e.id from public.events e where e.created_by = p_user and e.event_date < now()
  )
  select 'events_attended_past', (select count(*)::int from public.event_attendees a
    join public.events e on e.id = a.event_id
    where a.user_id = p_user and a.status = 'attending' and e.event_date < now())
  union all select 'events_hosted_past', (select count(*)::int from hosted)
  union all select 'cheers_received_total', (select count(*)::int from cheers_in)
  union all select 'cheers_given_events', (select count(distinct c.event_id)::int from public.cheers c where c.giver_id = p_user)
  union all select 'spike_cheers', (select count(*)::int from cheers_in where cheer_type = 'spike')
  union all select 'serve_cheers', (select count(*)::int from cheers_in where cheer_type = 'serve')
  union all select 'block_cheers', (select count(*)::int from cheers_in where cheer_type = 'block')
  union all select 'set_cheers', (select count(*)::int from cheers_in where cheer_type = 'set')
  union all select 'dig_pass_cheers', (select count(*)::int from cheers_in where cheer_type in ('dig', 'pass'))
  union all select 'communication_cheers', (select count(*)::int from cheers_in where cheer_type = 'communication')
  union all select 'beta_active', 1
  union all select 'tournament_hosted', (select case when exists (
    select 1 from hosted h join public.event_tags et on et.event_id = h.id join public.tags t on t.id = et.tag_id
    where lower(t.name) like '%tournament%') then 1 else 0 end)
  union all select 'profile_complete', (select case when
    coalesce(p.first_name, '') <> '' and coalesce(p.last_name, '') <> ''
    and coalesce(array_length(p.position, 1), 0) > 0 and coalesce(p.avatar_url, '') <> ''
    then 1 else 0 end from public.profiles p where p.id = p_user)
$$;

/**
 * Awards and upgrades a player's badges from their stats. Never downgrades or removes one (hand
 * granted badges survive). Sends one badge_earned notification per new badge or tier when
 * p_notify. Returns the rows that changed.
 */
create or replace function public.award_badges_for(p_user uuid, p_notify boolean default true)
returns setof public.user_badges
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v public.user_badges;
begin
  for r in
    with best as (
      select distinct on (t.badge_type) t.badge_type, t.tier, t.label, t.description
      from public.badge_tiers() t
      join public.badge_stats(p_user) s on s.stat = t.stat
      where s.value >= t.threshold
      order by t.badge_type, t.tier desc
    )
    select b.*, ub.id as existing_id
    from best b
    left join public.user_badges ub on ub.user_id = p_user and ub.badge_type = b.badge_type
    where ub.id is null or b.tier > ub.tier
  loop
    v := null;
    if r.existing_id is null then
      insert into public.user_badges (user_id, badge_type, tier)
      values (p_user, r.badge_type, r.tier)
      on conflict (user_id, badge_type) do nothing
      returning * into v;
    else
      update public.user_badges set tier = r.tier, awarded_at = now()
      where id = r.existing_id and tier < r.tier
      returning * into v;
    end if;
    continue when v.id is null;
    return next v;
    if p_notify and public.notification_pref_enabled(p_user, 'in_app', 'badge_earned') then
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (
        p_user, 'badge_earned',
        case when r.existing_id is null then 'Badge unlocked: ' else 'Badge upgraded: ' end || r.label,
        r.description,
        jsonb_build_object('badge_type', r.badge_type, 'deep_link', '/settings/badges?badge=' || r.badge_type)
      );
    end if;
  end loop;
  return;
end;
$$;

/** The signed-in player's own badges: the app calls this where it used to write the rows itself. */
create or replace function public.award_my_badges()
returns setof public.user_badges
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '28000';
  end if;
  return query select * from public.award_badges_for(auth.uid(), true);
end;
$$;

revoke all on function public.badge_tiers() from public, anon, authenticated;
revoke all on function public.badge_stats(uuid) from public, anon, authenticated;
revoke all on function public.award_badges_for(uuid, boolean) from public, anon, authenticated;
revoke all on function public.award_my_badges() from public, anon;
grant execute on function public.award_my_badges() to authenticated;

-- Players may only choose how their badges are shown.
revoke insert, update, delete, truncate, references, trigger on public.user_badges from anon, authenticated;
grant update (display_order, display_tier) on public.user_badges to authenticated;

-- Backfill: everyone gets what they've already earned, without a notification (and so without a
-- push) for each one.
select count(*) from public.profiles p, lateral public.award_badges_for(p.id, false);

select public.note_migration('20261204170000_badges_on_server.sql');
