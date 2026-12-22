-- A job no migration gave time to run yet isn't reported; one that never runs is, once its limit passed.
begin;
select plan(4);

select cron.schedule('t-new-daily', '20 9 * * *', 'select 1');
insert into public.alert_job_expectations (jobname, max_age_minutes) values ('t-new-daily', 1560);
create function pg_temp.reported() returns boolean language sql as
  $$ select exists (select 1 from public.health_problems(false) where check_name = 'job: t-new-daily') $$;

select ok(not pg_temp.reported(), 'just added, not run yet: fine');
update public.alert_job_expectations set expected_since = now() - interval '27 hours' where jobname = 't-new-daily';
select ok(pg_temp.reported(), 'added 27 hours ago and never ran: reported');
insert into public.alert_job_expectations (jobname, max_age_minutes) values ('t-new-daily', 1560)
  on conflict (jobname) do update set max_age_minutes = excluded.max_age_minutes;
select ok(not pg_temp.reported(), 'a migration that writes the list again starts the wait again');
select cron.unschedule('t-new-daily');
select ok(pg_temp.reported(), 'a missing job is reported at once');

select * from finish();
rollback;
