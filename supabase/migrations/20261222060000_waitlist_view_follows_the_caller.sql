-- event_attendees_waitlisted is for counting: it now follows the reader's own access, like
-- event_attendees_attending, and can't be written through. Put on live by hand on Dec 22 2026 (approved
-- by the owner); this records it and brings beta level. Running it again changes nothing.
-- Guard: supabase/tests/views.test.sql, for every view.
alter view public.event_attendees_waitlisted set (security_invoker = true);
revoke all on public.event_attendees_waitlisted from anon, authenticated;
grant select on public.event_attendees_waitlisted to anon, authenticated;
select public.note_migration('20261222060000_waitlist_view_follows_the_caller.sql');
