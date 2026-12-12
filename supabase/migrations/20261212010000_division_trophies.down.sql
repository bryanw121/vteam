create or replace function public.complete_tournament(p_tournament_id uuid, p_podium jsonb)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.tournaments%rowtype;
  v_firsts integer;
  v_seconds integer;
  v_thirds integer;
  v_entries integer;
  v_valid integer;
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

  select count(*),
         count(*) filter (where e->>'place' = '1'),
         count(*) filter (where e->>'place' = '2'),
         count(*) filter (where e->>'place' = '3')
    into v_entries, v_firsts, v_seconds, v_thirds
  from jsonb_array_elements(p_podium) e;
  if v_firsts <> 1 or v_seconds > 1 or v_thirds > 2 or v_entries <> v_firsts + v_seconds + v_thirds then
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
  insert into public.tournament_trophies (tournament_id, team_id, user_id, place, tournament_title, tournament_date, team_name)
  select distinct on (m.user_id)
         p_tournament_id, tt.id, m.user_id, (e->>'place')::smallint, v_t.title, v_t.start_date, tt.name
  from jsonb_array_elements(p_podium) e
  join public.tournament_teams tt on tt.id::text = e->>'team_id'
  join public.tournament_team_members m on m.team_id = tt.id
  order by m.user_id, (e->>'place')::smallint;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

drop index if exists public.tournament_trophies_division_id_idx;
alter table public.tournament_trophies drop column if exists division_name, drop column if exists division_id;

select public.unnote_migration('20261212010000_division_trophies.sql');
