-- Alarms before a Supabase plan limit (Dec 9 2026): plan_limit_problems() reports anything at 75%
-- or more of what the plan includes, nothing below it, and health_problems() carries the real
-- measurement, so the phone and email alerts fire with weeks of warning.
begin;
select plan(8);

select ok((select count(*) from public.plan_limit_problems(
  '{"database_mb": 100, "storage_mb": 10, "realtime_peak": 5, "monthly_active_users": 4}'::jsonb)) = 0,
  'well under every limit: nothing reported');

select ok((select count(*) from public.plan_limit_problems(
  '{"database_mb": 6143, "storage_mb": 76799, "realtime_peak": 374, "monthly_active_users": 74999}'::jsonb)) = 0,
  'just under 75% of every limit: nothing reported');

select is((select check_name from public.plan_limit_problems(
  '{"database_mb": 6144, "storage_mb": 10, "realtime_peak": 5, "monthly_active_users": 4}'::jsonb)),
  'plan limit: database size', 'database at 75%: reported');

select ok((select detail from public.plan_limit_problems(
  '{"database_mb": 6144, "storage_mb": 10, "realtime_peak": 5, "monthly_active_users": 4}'::jsonb)) like '6144 MB of 8192 MB (75%)%',
  'the detail says how much of what, and the share');

select is((select check_name from public.plan_limit_problems(
  '{"database_mb": 1, "storage_mb": 90000, "realtime_peak": 5, "monthly_active_users": 4}'::jsonb)),
  'plan limit: file storage (photos)', 'photos at 88%: reported');

select is((select count(*)::int from public.plan_limit_problems(
  '{"database_mb": 9000, "storage_mb": 1, "realtime_peak": 600, "monthly_active_users": 99000}'::jsonb)),
  3, 'three over: three reported');

-- The real measurement has every limit's key, so none is silently skipped.
select ok((select bool_and(public.plan_usage() ? k) from jsonb_object_keys(public.plan_limits()) k),
  'plan_usage() measures every limit in plan_limits()');

select lives_ok($$ select * from public.health_problems(false) $$, 'health_problems() runs with the plan check in it');

select * from finish();
rollback;
