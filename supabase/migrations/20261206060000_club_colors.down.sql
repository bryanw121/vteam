-- Undo club colors.
create or replace function public.get_feed_span(
  p_start timestamptz,
  p_end timestamptz,
  p_external_updated_since timestamptz default null
)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with
  me as (
    select auth.uid() as uid
  ),
  span_events as (
    select e.*
    from events e
    where e.event_date >= (p_start at time zone 'UTC')
      and e.event_date < (p_end at time zone 'UTC')
      and e.cancelled_at is null
  ),
  event_json as (
    select
      e.event_date,
      jsonb_build_object(
        'id', e.id,
        'created_by', e.created_by,
        'club_id', e.club_id,
        'title', e.title,
        'location', e.location,
        'event_date', e.event_date,
        'duration_minutes', e.duration_minutes,
        'max_attendees', e.max_attendees,
        'created_at', e.created_at,
        'price', e.price,
        'requires_approval', e.requires_approval,
        'surface', e.surface,
        'profiles', (
          select jsonb_build_object(
            'id', p.id, 'username', p.username, 'first_name', p.first_name,
            'last_name', p.last_name, 'avatar_url', p.avatar_url
          )
          from profiles p
          where p.id = e.created_by
        ),
        'event_attendees_attending', jsonb_build_array(jsonb_build_object(
          'count', (select count(*) from event_attendees_attending a where a.event_id = e.id)
        )),
        'event_guests_attending', jsonb_build_array(jsonb_build_object(
          'count', (select count(*) from event_guests_attending g where g.event_id = e.id)
        )),
        'event_attendees_waitlisted', jsonb_build_array(jsonb_build_object(
          'count', (select count(*) from event_attendees_waitlisted w where w.event_id = e.id)
        )),
        'event_tags', coalesce((
          select jsonb_agg(jsonb_build_object(
            'tag_id', et.tag_id,
            'tags', (
              select jsonb_build_object(
                'id', t.id, 'name', t.name, 'category', t.category, 'display_order', t.display_order
              )
              from tags t
              where t.id = et.tag_id
            )
          ))
          from event_tags et
          where et.event_id = e.id
        ), '[]'::jsonb),
        'clubs', (
          select jsonb_build_object('id', c.id, 'name', c.name, 'avatar_url', c.avatar_url)
          from clubs c
          where c.id = e.club_id
        )
      )
      || case
           when (select uid from me) is null then '{}'::jsonb
           else jsonb_build_object('my_attendance', coalesce((
             select jsonb_agg(jsonb_build_object('user_id', ea.user_id, 'status', ea.status))
             from event_attendees ea
             where ea.event_id = e.id
               and ea.user_id = (select uid from me)
           ), '[]'::jsonb))
         end as item
    from span_events e
  ),
  tournament_json as (
    select
      t.start_date,
      jsonb_build_object(
        'id', t.id,
        'created_by', t.created_by,
        'club_id', t.club_id,
        'title', t.title,
        'location', t.location,
        'start_date', t.start_date,
        'max_teams', t.max_teams,
        'price', t.price,
        'skill_levels', t.skill_levels,
        'status', t.status,
        'created_at', t.created_at,
        'profiles', (
          select jsonb_build_object(
            'id', p.id, 'username', p.username, 'first_name', p.first_name,
            'last_name', p.last_name, 'avatar_url', p.avatar_url
          )
          from profiles p
          where p.id = t.created_by
        ),
        'clubs', (
          select jsonb_build_object('id', c.id, 'name', c.name, 'avatar_url', c.avatar_url)
          from clubs c
          where c.id = t.club_id
        )
      ) as item
    from tournaments t
    where t.start_date >= p_start
      and t.start_date < p_end
      and t.status <> 'draft'
      and t.status <> 'cancelled'
  ),
  external_json as (
    select
      s.starts_at,
      jsonb_build_object(
        'id', s.id,
        'source_id', s.source_id,
        'region', s.region,
        'title', s.title,
        'venue', s.venue,
        'city', s.city,
        'surface', s.surface,
        'session_type', s.session_type,
        'level', s.level,
        'price', s.price,
        'starts_at', s.starts_at,
        'ends_at', s.ends_at,
        'signup_url', s.signup_url,
        'signup_label', s.signup_label,
        'note', s.note,
        'verified_at', s.verified_at
      ) as item
    from external_sessions s
    where s.starts_at >= p_start
      and s.starts_at < p_end
      and s.canceled = false
      and s.updated_at >= coalesce(p_external_updated_since, now() - interval '12 hours')
  ),
  preview_json as (
    select jsonb_build_object(
      'event_id', ranked.event_id,
      'user_id', ranked.user_id,
      'username', p.username,
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url
    ) as item
    from (
      select
        ea.event_id,
        ea.user_id,
        ea.joined_at,
        row_number() over (partition by ea.event_id order by ea.joined_at asc) as rn
      from event_attendees ea
      where ea.status = 'attending'
        and ea.event_id in (select id from span_events)
    ) ranked
    join profiles p on p.id = ranked.user_id
    where ranked.rn <= 3
  )
  select jsonb_build_object(
    'events',      coalesce((select jsonb_agg(item order by event_date) from event_json), '[]'::jsonb),
    'tournaments', coalesce((select jsonb_agg(item order by start_date) from tournament_json), '[]'::jsonb),
    'external',    coalesce((select jsonb_agg(item order by starts_at) from external_json), '[]'::jsonb),
    'previews',    coalesce((select jsonb_agg(item) from preview_json), '[]'::jsonb)
  );
$$;

alter table public.clubs drop column if exists color_layout, drop column if exists colors;
drop function if exists public.club_colors_valid(text[]);
drop function if exists public.club_color_readable(text);

delete from public.user_reports where context_kind = 'club';
alter table public.user_reports drop constraint if exists user_reports_context_kind_check;
alter table public.user_reports add constraint user_reports_context_kind_check
  check (context_kind in ('profile', 'dm', 'message', 'event_comment', 'club_post'));
create or replace function public.report_user(
  p_target uuid,
  p_kind text,
  p_context_id uuid,
  p_reason text,
  p_details text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_snapshot text;
  v_id uuid;
begin
  if uid is null then
    raise exception 'Sign in to report someone' using errcode = '28000';
  end if;
  if p_target is null or p_target = uid then
    raise exception 'You can''t report yourself' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_target) then
    raise exception 'Player not found' using errcode = 'P0002';
  end if;
  if p_kind is null or p_kind not in ('profile', 'dm', 'message', 'event_comment', 'club_post') then
    raise exception 'Unknown report context' using errcode = '22023';
  end if;
  if p_reason is null or p_reason not in ('harassment', 'hate', 'spam', 'unsafe_play', 'fake_profile', 'other') then
    raise exception 'Pick a reason' using errcode = '22023';
  end if;
  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'Details can be at most 1000 characters' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.user_reports r
     where r.reporter_id = uid and r.target_id = p_target and r.status = 'open'
       and r.context_kind = p_kind and r.context_id is not distinct from p_context_id
  ) then
    raise exception 'You already reported this. We''ll review it soon.' using errcode = 'P0001';
  end if;
  if not public.check_rate_limit('report:' || uid::text, 10, 86400) then
    raise exception 'Too many reports today. Try again tomorrow.' using errcode = 'P0001';
  end if;

  -- Keep the reported text, but only what the reporter can see.
  if p_context_id is not null then
    if p_kind = 'message' then
      select m.content into v_snapshot from public.messages m
       where m.id = p_context_id and m.sender_id = p_target
         and exists (select 1 from public.conversation_members cm where cm.conversation_id = m.conversation_id and cm.user_id = uid);
    elsif p_kind = 'event_comment' then
      select c.body into v_snapshot from public.event_comments c
       where c.id = p_context_id and c.user_id = p_target;
    elsif p_kind = 'club_post' then
      select cp.body into v_snapshot from public.club_posts cp
       where cp.id = p_context_id and cp.created_by = p_target
         and exists (select 1 from public.club_members mm where mm.club_id = cp.club_id and mm.user_id = uid);
    end if;
  end if;

  insert into public.user_reports (reporter_id, target_id, context_kind, context_id, context_snapshot, reason, details)
  values (uid, p_target, p_kind, p_context_id, left(v_snapshot, 2000), p_reason, v_details)
  returning id into v_id;
  return v_id;
end;
$$;

select public.unnote_migration('20261206060000_club_colors.sql');
