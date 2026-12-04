drop trigger if exists trg_event_attendees_join_request on public.event_attendees;
drop function if exists public.notify_join_request_change();
drop trigger if exists notify_cohost_added on public.event_cohosts;
drop function if exists public.notify_cohost_added();
drop policy if exists event_comments_update_own on public.event_comments;
revoke update (body, edited_at, deleted_at) on public.event_comments from authenticated;
grant update on public.event_comments to anon, authenticated;

select public.unnote_migration('20261204171000_refused_client_writes.sql');
