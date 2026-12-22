-- The write grants are left off on purpose: nothing ever used them.
alter view public.event_attendees_waitlisted reset (security_invoker);
select public.unnote_migration('20261222060000_waitlist_view_follows_the_caller.sql');
