-- Undo: teammates go with a deleted pass holder again, and return_team_spot as in 20261206010000.
drop trigger if exists trg_profiles_keep_teammates on public.profiles;
drop function if exists public.keep_teammates_on_account_deletion();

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
  elsif OLD.status = 'attending' then
    -- The team gave up its spots (left, ran out of time, or the game was called off).
    insert into public.notifications (user_id, notification_type, title, body, data)
    select OLD.user_id, 'removed_from_game', btrim(ev.title) || ': your team''s spots were given up',
           'The team pass you were on no longer has spots in this game. Join it yourself to play.',
           jsonb_build_object('event_id', OLD.event_id, 'deep_link', '/event/' || OLD.event_id::text)
      from public.events ev where ev.id = OLD.event_id and ev.cancelled_at is null;
  end if;
  return OLD;
end;
$function$;

select public.unnote_migration('20261221180000_account_deletion_team_pass.sql');
