-- Skelly's imports in one slot: the leagues and tournaments import moves from :40 to :25 (every
-- 2 hours), next to the hourly session import.
-- Skelly's free database wakes for each call and stays up about five minutes, and its budget is
-- 96 five-minute slots a day. vteam's two imports at :25 and :40 took 36 of them; calling both at
-- :25 takes 24, so 12 more are left for Skelly's visitors (Skelly #490, Dec 20 2026).
-- schedule-only: beta's ledger can't record a schedule (scripts/beta-migrations.mjs runs it as is).
-- no-test: schedule only, no function changes; __tests__/skellyImports.test.ts checks every
-- Skelly import runs in the same minute.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'ingest-schelagg-programs') then
    perform cron.unschedule('ingest-schelagg-programs');
  end if;
  perform cron.schedule('ingest-schelagg-programs', '25 */2 * * *', 'select public.ingest_schelagg_programs()');
end
$$;

select public.note_migration('20261220200000_skelly_imports_one_slot.sql');
