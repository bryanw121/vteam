-- Undo: a teammate who leaves always gives the spot back to the team.
create or replace function public.return_team_spot()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare h record;
begin
  if OLD.pass_hold_id is null then return OLD; end if;
  select id, user_id, released_at, left_at into h from public.event_payment_holds where id = OLD.pass_hold_id;
  if found and h.released_at is null and h.left_at is null
     and exists (select 1 from public.events where id = OLD.event_id and event_date > now() and cancelled_at is null) then
    insert into public.event_guests (event_id, added_by, first_name, last_name, status, pass_hold_id)
    values (OLD.event_id, h.user_id, 'Open spot', '', 'attending', h.id);
    -- They left on their own: the pass holder hears it, so they can give the spot to someone else.
    if auth.uid() = OLD.user_id then
      insert into public.notifications (user_id, notification_type, title, body, data)
      select h.user_id, 'teammate_left',
             coalesce((select nullif(btrim(first_name), '') from public.profiles where id = OLD.user_id), 'A teammate')
               || ' left your team for ' || btrim(e.title),
             'Their spot is still yours. Give it to someone else from Your team.',
             jsonb_build_object('event_id', OLD.event_id, 'deep_link', '/event/' || OLD.event_id::text)
        from public.events e where e.id = OLD.event_id;
    end if;
  elsif OLD.status = 'attending' then
    -- The team gave up its spots (left, ran out of time, or the game was called off).
    insert into public.notifications (user_id, notification_type, title, body, data)
    select OLD.user_id, 'removed_from_game', btrim(e.title) || ': your team''s spots were given up',
           'The team pass you were on no longer has spots in this game. Join it yourself to play.',
           jsonb_build_object('event_id', OLD.event_id, 'deep_link', '/event/' || OLD.event_id::text)
      from public.events e where e.id = OLD.event_id and e.cancelled_at is null;
  end if;
  return OLD;
end;
$$;

select public.unnote_migration('20261205240000_teammate_leave_credit.sql');
