-- One podium per division (#623, Bryan's Dec 7 revision). A tournament with divisions (Platinum,
-- Gold…) crowns a champion, runner-up and third(s) in each, and every trophy knows its division.
--
-- tournament_trophies gains `division_id` (null for a tournament without divisions) and a
-- `division_name` snapshot, like `team_name`, so a renamed or deleted division keeps the label
-- ("1st · Gold"). complete_tournament(p_tournament_id, p_podium) accepts `division_id` on each entry
-- and checks each division's places on their own: one champion, at most one runner-up and two thirds
-- per division (or for the whole tournament when no entry names a division). A division of another
-- tournament is refused (22023). Old builds send no division_id: unchanged for them.
-- A player is on one team, so the unique (tournament_id, user_id) still holds. Expand only.

alter table public.tournament_trophies
  add column if not exists division_id uuid references public.tournament_divisions (id) on delete set null,
  add column if not exists division_name text;

comment on column public.tournament_trophies.division_id is 'The division this place was won in (#623); null without divisions.';
comment on column public.tournament_trophies.division_name is 'The division''s name when the trophy was given, kept if it is renamed or deleted.';

create index if not exists tournament_trophies_division_id_idx on public.tournament_trophies (division_id);

create or replace function public.complete_tournament(p_tournament_id uuid, p_podium jsonb)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.tournaments%rowtype;
  v_entries integer;
  v_valid integer;
  v_bad_groups integer;
  v_foreign integer;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Sign in to finish the tournament' using errcode = '28000';
  end if;
  select * into v_t from public.tournaments where id = p_tournament_id for update;
  if not found or v_t.created_by <> v_uid then
    raise exception 'Only the organizer can finish the tournament' using errcode = '42501';
  end if;
  if v_t.status = 'cancelled' then
    raise exception 'This tournament was cancelled' using errcode = 'P0001';
  end if;
  if p_podium is null or jsonb_typeof(p_podium) <> 'array' then
    raise exception 'p_podium must be a JSON array' using errcode = '22023';
  end if;

  -- Every named division is one of this tournament's.
  select count(*) into v_foreign
  from jsonb_array_elements(p_podium) e
  where nullif(e->>'division_id', '') is not null
    and not exists (select 1 from public.tournament_divisions d
                    where d.id::text = e->>'division_id' and d.tournament_id = p_tournament_id);
  if v_foreign > 0 then
    raise exception 'A podium division must belong to this tournament' using errcode = '22023';
  end if;

  -- Each division (or the whole tournament) has one champion, at most one runner-up, two thirds.
  select count(*) into v_entries from jsonb_array_elements(p_podium);
  select count(*) into v_bad_groups
  from (
    select nullif(e->>'division_id', '') as division,
           count(*) filter (where e->>'place' = '1') as firsts,
           count(*) filter (where e->>'place' = '2') as seconds,
           count(*) filter (where e->>'place' = '3') as thirds,
           count(*) as n
    from jsonb_array_elements(p_podium) e
    group by 1
  ) g
  where g.firsts <> 1 or g.seconds > 1 or g.thirds > 2 or g.n <> g.firsts + g.seconds + g.thirds;
  if v_entries = 0 or v_bad_groups > 0 then
    raise exception 'A podium has one champion, at most one runner-up and at most two third places' using errcode = '22023';
  end if;

  -- Every entry is a distinct registered team of this tournament.
  select count(distinct tt.id) into v_valid
  from jsonb_array_elements(p_podium) e
  join public.tournament_teams tt
    on tt.id::text = e->>'team_id' and tt.tournament_id = p_tournament_id and tt.status = 'registered';
  if v_valid <> v_entries then
    raise exception 'Podium teams must be different registered teams of this tournament' using errcode = '22023';
  end if;

  update public.tournaments set status = 'completed' where id = p_tournament_id;

  delete from public.tournament_trophies where tournament_id = p_tournament_id;
  insert into public.tournament_trophies (tournament_id, team_id, user_id, place, tournament_title, tournament_date, team_name, division_id, division_name)
  select distinct on (m.user_id)
         p_tournament_id, tt.id, m.user_id, (e->>'place')::smallint, v_t.title, v_t.start_date, tt.name, d.id, d.name
  from jsonb_array_elements(p_podium) e
  join public.tournament_teams tt on tt.id::text = e->>'team_id'
  join public.tournament_team_members m on m.team_id = tt.id
  left join public.tournament_divisions d on d.id::text = nullif(e->>'division_id', '')
  order by m.user_id, (e->>'place')::smallint;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

select public.note_migration('20261212010000_division_trophies.sql');
