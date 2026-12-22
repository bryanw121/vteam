begin;
select plan(2);

-- A view runs with its owner's access unless it is `security_invoker`, so one that players can also
-- write to goes around the row rules of its table (Dec 22 2026). Read-only headcounts may be owner's.
select is_empty($$
  select c.relname::text
    from pg_class c, unnest(array['anon', 'authenticated']) as role(name), unnest(array['insert', 'update', 'delete']) as op(name)
   where c.relkind = 'v' and c.relnamespace = 'public'::regnamespace
     and not coalesce(array_to_string(c.reloptions, ',') ~ 'security_invoker=(true|on|1)', false)
     and has_table_privilege(role.name, c.oid, op.name)
$$, 'no view that runs as its owner can be written to by players or visitors');

select ok(has_table_privilege('anon', 'public.event_attendees_waitlisted', 'select')
      and has_table_privilege('authenticated', 'public.event_attendees_waitlisted', 'select'),
  'everyone can still count who is waiting');

select * from finish();
rollback;
