-- Two writes the app makes that live has always refused (#495, Dec 4 2026), found with #489:
-- 1. Editing or deleting your own event comment: event_comments had no UPDATE policy (deleting is an
--    update of deleted_at). 0 of 53 comments on live were ever edited or deleted.
-- 2. The "you've been added as a co-host" notification: the app inserted it, and players can't
--    insert notifications. 0 were ever sent. A trigger sends it now.
-- 3. Join requests, approvals and denials: same refused insert, so a host never heard about a
--    request and a player never heard back. A trigger sends them now.
-- Guard: __tests__/clientWrites.test.ts + supabase/tests/client_writes.test.sql (every direct client
-- write has a grant and a policy that allow it).

drop policy if exists event_comments_update_own on public.event_comments;
create policy event_comments_update_own on public.event_comments
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
revoke update on public.event_comments from anon, authenticated;
grant update (body, edited_at, deleted_at) on public.event_comments to authenticated;

create or replace function public.notify_cohost_added()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  if new.user_id = coalesce(new.added_by, (select auth.uid())) then
    return new;
  end if;
  if not public.notification_pref_enabled(new.user_id, 'in_app', 'cohost_added') then
    return new;
  end if;
  select e.title into v_title from public.events e where e.id = new.event_id;
  insert into public.notifications (user_id, notification_type, title, body, data)
  values (
    new.user_id, 'cohost_added', 'You''ve been added as a co-host',
    'You are now a co-host for "' || left(coalesce(v_title, 'a game'), 80) || '".',
    jsonb_build_object('event_id', new.event_id, 'deep_link', '/event/' || new.event_id)
  );
  return new;
end;
$$;
revoke all on function public.notify_cohost_added() from public, anon, authenticated;

drop trigger if exists notify_cohost_added on public.event_cohosts;
create trigger notify_cohost_added
  after insert on public.event_cohosts
  for each row execute function public.notify_cohost_added();

create or replace function public.notify_join_request_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event record;
  v_reason text;
  v_type text;
begin
  select e.id, e.title, e.created_by into v_event from public.events e where e.id = new.event_id;
  if v_event.id is null then
    return new;
  end if;

  if new.status = 'requested' and (tg_op = 'INSERT' or old.status is distinct from 'requested') then
    if v_event.created_by is not null and v_event.created_by <> new.user_id
       and public.notification_pref_enabled(v_event.created_by, 'in_app', 'join_request') then
      insert into public.notifications (user_id, notification_type, title, body, data)
      values (
        v_event.created_by, 'join_request', 'New join request',
        'Someone requested to join "' || left(coalesce(v_event.title, 'your game'), 80) || '"',
        jsonb_build_object('event_id', new.event_id, 'requester_id', new.user_id,
          'deep_link', '/event/' || new.event_id || '?tab=people')
      );
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status = 'requested' and new.status in ('attending', 'denied') then
    v_type := case when new.status = 'attending' then 'request_approved' else 'request_denied' end;
    if not public.notification_pref_enabled(new.user_id, 'in_app', v_type) then
      return new;
    end if;
    if v_type = 'request_denied' then
      select d.reason into v_reason from public.event_attendee_denials d
       where d.event_id = new.event_id and d.user_id = new.user_id;
    end if;
    insert into public.notifications (user_id, notification_type, title, body, data)
    values (
      new.user_id, v_type,
      case when v_type = 'request_approved' then 'Request approved' else 'Request denied' end,
      'Your request to join "' || left(coalesce(v_event.title, 'the game'), 80) || '" was '
        || case when v_type = 'request_approved' then 'approved'
                when nullif(btrim(v_reason), '') is not null then 'denied: ' || left(v_reason, 200)
                else 'denied' end,
      jsonb_build_object('event_id', new.event_id, 'deep_link', '/event/' || new.event_id)
    );
  end if;
  return new;
end;
$$;
revoke all on function public.notify_join_request_change() from public, anon, authenticated;

drop trigger if exists trg_event_attendees_join_request on public.event_attendees;
create trigger trg_event_attendees_join_request
  after insert or update of status on public.event_attendees
  for each row execute function public.notify_join_request_change();

select public.note_migration('20261204171000_refused_client_writes.sql');
