do $$
begin
  if exists (select 1 from cron.job where jobname = 'ingest-schelagg-programs') then
    perform cron.unschedule('ingest-schelagg-programs');
  end if;
  perform cron.schedule('ingest-schelagg-programs', '40 */2 * * *', 'select public.ingest_schelagg_programs()');
end
$$;

select public.unnote_migration('20261220200000_skelly_imports_one_slot.sql');
