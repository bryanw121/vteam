-- Undo 20261212060000_objectionable_text_filter.sql.
drop trigger if exists zz_objectionable_text on public.messages;
drop trigger if exists zz_objectionable_text on public.event_comments;
drop trigger if exists zz_objectionable_text on public.club_posts;
drop trigger if exists zz_objectionable_text on public.club_post_comments;
drop trigger if exists zz_objectionable_text on public.tournament_comments;
drop trigger if exists zz_objectionable_text on public.events;
drop trigger if exists zz_objectionable_text on public.tournaments;
drop trigger if exists zz_objectionable_text on public.tournament_teams;
drop trigger if exists zz_objectionable_text on public.clubs;
drop trigger if exists zz_objectionable_text on public.club_poll_options;
drop trigger if exists zz_objectionable_text on public.profiles;
drop function if exists public.reject_objectionable_text();
drop function if exists public.text_is_objectionable(text);
drop table if exists public.blocked_terms;

select public.unnote_migration('20261212060000_objectionable_text_filter.sql');
