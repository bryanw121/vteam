-- #442: "You played with" on a game's recap and in Settings → Friends. One read over rows the
-- caller may already read (event_attendees and profiles are public; friendships and
-- friend_requests are the caller's own), so SECURITY INVOKER: RLS decides. Silences both ways
-- go through free_agent_visible() (#304). Signed-in players only.
create or replace function public.get_played_with(
  p_event_id uuid default null,
  p_days int default 90,
  p_limit int default 8
)
returns table (
  user_id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  selected_border text,
  games_together int,
  last_played_at timestamp,
  request_pending boolean
)
language sql
stable
security invoker
set search_path = public
as $$
  with me as (select auth.uid() as id),
  my_games as (
    -- Finished, not cancelled games the caller attended (not flagged a no-show).
    select e.id, e.event_date
    from public.events e
    join public.event_attendees a on a.event_id = e.id
    where a.user_id = (select id from me)
      and a.status = 'attending' and not coalesce(a.no_show, false)
      and e.cancelled_at is null
      and e.event_date + make_interval(mins => coalesce(e.duration_minutes, 120)) <= now()
      and case
        when p_event_id is not null then e.id = p_event_id
        else e.event_date > now() - make_interval(days => least(greatest(coalesce(p_days, 90), 1), 365))
      end
  ),
  together as (
    select a.user_id, count(*)::int as games_together, max(g.event_date) as last_played_at
    from my_games g
    join public.event_attendees a on a.event_id = g.id
    where a.status = 'attending' and not coalesce(a.no_show, false)
      and a.user_id <> (select id from me)
    group by a.user_id
  )
  select t.user_id, p.username, p.first_name, p.last_name, p.avatar_url, p.selected_border,
         t.games_together, t.last_played_at,
         exists (
           select 1 from public.friend_requests r
           where r.requester_id = (select id from me) and r.addressee_id = t.user_id and r.status = 'pending'
         ) as request_pending
  from together t
  join public.profiles p on p.id = t.user_id
  where not exists (
          select 1 from public.friendships f where f.user_id = (select id from me) and f.friend_id = t.user_id
        )
    and public.free_agent_visible(t.user_id)
  order by t.games_together desc, t.last_played_at desc, p.username
  limit least(greatest(coalesce(p_limit, 8), 1), 20)
$$;

comment on function public.get_played_with(uuid, int, int) is
  'People the caller attended a finished game with (one game, or the last p_days), minus friends and silences both ways (#442).';
revoke all on function public.get_played_with(uuid, int, int) from public, anon;
grant execute on function public.get_played_with(uuid, int, int) to authenticated;

select public.note_migration('20261207020000_get_played_with.sql');
