-- Deleting an account works for players who used a team pass, and takes no played game from a teammate.
--  1. A player who had played on a friend's team pass could never delete their account: return_team_spot
--     told the player being deleted, that notification had no profile to point at, and everything rolled back.
--  2. When the pass holder deleted theirs, teammates lost the game they had played (their roster row went
--     with the pass) and were told the team had given up its spots. A game that has started, or was
--     called off, keeps its teammates now; one still ahead works as before.
-- Every kind of account is deleted in supabase/tests/account_deletion.test.sql.

create or replace function public.return_team_spot()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h record; e record; v_name text; v_can_credit boolean;
begin
  if OLD.pass_hold_id is null then return OLD; end if;
  select id, user_id, released_at, left_at, paid_at into h from public.event_payment_holds where id = OLD.pass_hold_id;
  select id, title, event_date, cancelled_at into e from public.events where id = OLD.event_id;
  if h.id is not null and h.released_at is null and h.left_at is null
     and e.event_date > now() and e.cancelled_at is null then
    -- The spot stays the team's: the pass holder gives it to someone else, or (24+ hours out, open
    -- play, paid) takes a credit for it with credit_team_spot.
    insert into public.event_guests (event_id, added_by, first_name, last_name, status, pass_hold_id)
    values (OLD.event_id, h.user_id, 'Open spot', '', 'attending', h.id);
    if auth.uid() = OLD.user_id then
      v_name := coalesce((select nullif(btrim(first_name), '') from public.profiles where id = OLD.user_id), 'A teammate');
      v_can_credit := h.paid_at is not null and not public.event_is_tournament(OLD.event_id)
        and e.event_date - now() >= make_interval(hours => public.payment_refund_cutoff_hours());
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (h.user_id, 'teammate_left', v_name || ' left your team for ' || btrim(e.title),
              case when v_can_credit then 'Give their spot to someone, or take an open play credit for it.'
                   else 'Their spot is still yours. Give it to someone else from Your team.' end,
              jsonb_build_object('event_id', OLD.event_id, 'deep_link', '/event/' || OLD.event_id::text));
    end if;
  elsif OLD.status = 'attending' and exists (select 1 from public.profiles where id = OLD.user_id) then
    -- The team gave up its spots (left, ran out of time, or the game was called off). Not when the
    -- player's own account is being deleted: they are gone, and a notice to them would stop it.
    insert into public.notifications (user_id, notification_type, title, body, data)
    select OLD.user_id, 'removed_from_game', btrim(ev.title) || ': your team''s spots were given up',
           'The team pass you were on no longer has spots in this game. Join it yourself to play.',
           jsonb_build_object('event_id', OLD.event_id, 'deep_link', '/event/' || OLD.event_id::text)
      from public.events ev where ev.id = OLD.event_id and ev.cancelled_at is null;
  end if;
  return OLD;
end;
$function$;

create or replace function public.keep_teammates_on_account_deletion()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  update public.event_attendees a set pass_hold_id = null
    from public.event_payment_holds h, public.events e
   where h.user_id = OLD.id and a.pass_hold_id = h.id and e.id = h.event_id
     and (e.event_date <= (now() at time zone 'utc') or e.cancelled_at is not null);
  -- Then the passes themselves, here rather than by the profile's cascade: that one clears a teammate's
  -- added_by and removes the pass in an order that depends on when each key was made, and could leave
  -- the teammate's row pointing at a pass already gone, which failed the whole deletion.
  delete from public.event_payment_holds where user_id = OLD.id;
  return OLD;
end;
$$;
revoke all on function public.keep_teammates_on_account_deletion() from public, anon, authenticated;
create trigger trg_profiles_keep_teammates
  before delete on public.profiles
  for each row execute function public.keep_teammates_on_account_deletion();

select public.note_migration('20261221180000_account_deletion_team_pass.sql');
