begin;
select plan(1);

-- Every table the app writes to directly, by operation (#489, #495). __tests__/clientWrites.test.ts
-- keeps this list equal to what the app's code does. Each must have, for `authenticated`:
-- a grant (on the table, or on at least one column) and, when the table has RLS on, a permissive
-- policy for that command. Before Dec 4 2026 badges, comment edits and four kinds of notification
-- had neither, and every one of those writes was refused without anyone noticing.
create temp table client_writes (t text, op text) on commit drop;
insert into client_writes values
    ('app_events', 'insert'),
    ('chat_silences', 'delete'),
    ('chat_silences', 'insert'),
    ('cheers', 'delete'),
    ('cheers', 'insert'),
    ('club_members', 'delete'),
    ('club_members', 'insert'),
    ('club_post_comments', 'insert'),
    ('club_post_likes', 'delete'),
    ('club_post_likes', 'insert'),
    ('club_posts', 'insert'),
    ('clubs', 'delete'),
    ('clubs', 'insert'),
    ('clubs', 'update'),
    ('event_attendees', 'delete'),
    ('event_attendees', 'insert'),
    ('event_attendees', 'update'),
    ('event_cohosts', 'delete'),
    ('event_cohosts', 'insert'),
    ('event_comments', 'insert'),
    ('event_comments', 'update'),
    ('event_guests', 'delete'),
    ('event_guests', 'insert'),
    ('event_guests', 'update'),
    ('event_payments', 'delete'),
    ('event_payments', 'insert'),
    ('events', 'delete'),
    ('feedback_submissions', 'insert'),
    ('message_reactions', 'delete'),
    ('message_reactions', 'insert'),
    ('messages', 'insert'),
    ('messages', 'update'),
    ('profiles', 'update'),
    ('program_free_agents', 'delete'),
    ('program_free_agents', 'insert'),
    ('program_free_agents', 'update'),
    ('push_tokens', 'delete'),
    ('push_tokens', 'insert'),
    ('push_tokens', 'update'),
    ('tournament_comments', 'insert'),
    ('tournament_comments', 'update'),
    ('tournament_matches', 'delete'),
    ('tournament_matches', 'insert'),
    ('tournament_matches', 'update'),
    ('tournament_prizes', 'delete'),
    ('tournament_prizes', 'insert'),
    ('tournament_sets', 'delete'),
    ('tournament_sets', 'insert'),
    ('tournament_team_invitations', 'insert'),
    ('tournament_team_invitations', 'update'),
    ('tournament_team_join_requests', 'insert'),
    ('tournament_team_join_requests', 'update'),
    ('tournament_team_members', 'insert'),
    ('tournament_team_members', 'update'),
    ('tournament_teams', 'delete'),
    ('tournament_teams', 'insert'),
    ('tournament_teams', 'update'),
    ('tournaments', 'update'),
    ('user_badges', 'update'),
    ('user_event_templates', 'insert'),
    ('user_settings', 'insert'),
    ('user_settings', 'update')
;

select is(
  (select string_agg(w.t || '.' || w.op, ', ' order by w.t, w.op)
     from client_writes w
     join pg_class c on c.relname = w.t and c.relnamespace = 'public'::regnamespace
    where not (
      (case when w.op = 'delete' then has_table_privilege('authenticated', c.oid, 'delete')
            else has_any_column_privilege('authenticated', c.oid, w.op) end)
      and (not c.relrowsecurity or exists (
        select 1 from pg_policies p
         where p.schemaname = 'public' and p.tablename = w.t and p.permissive = 'PERMISSIVE'
           and p.cmd in (upper(w.op), 'ALL')
           and p.roles && array['authenticated', 'public']::name[])))),
  null,
  'every direct client write has a grant and a policy that allow it'
);

select * from finish();
rollback;
