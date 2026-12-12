do $$
begin
  if to_regnamespace('beta_meta') is null then
    return;
  end if;
  execute 'alter role authenticator reset pgrst.db_pre_request';
  execute 'alter role authenticator reset app.api_guard_mode';
  notify pgrst, 'reload config';
exception when insufficient_privilege then
  raise notice 'api_guard: could not detach the hook (%)', sqlerrm;
end
$$;

drop function if exists public.api_guard();
drop function if exists public.api_guard_count(text, text, timestamptz);
drop function if exists public.api_guard_limits(text);
drop table if exists public.api_guard_daily;
drop table if exists public.api_guard_buckets;

select public.unnote_migration('20261212030000_api_guard.sql');
