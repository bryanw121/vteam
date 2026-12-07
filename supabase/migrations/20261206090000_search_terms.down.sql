do $$
begin
  if exists (select 1 from cron.job where jobname = 'prune-search-terms') then
    perform cron.unschedule('prune-search-terms');
  end if;
end $$;
drop function if exists public.prune_search_terms();
drop function if exists public.admin_search_terms(date, date);
drop function if exists public.note_search_term(text, text, text, integer, text);
drop function if exists public.search_term_normalized(text);
drop table if exists public.search_terms;

select public.unnote_migration('20261206090000_search_terms.sql');
