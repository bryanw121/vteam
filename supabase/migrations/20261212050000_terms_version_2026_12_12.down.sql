-- Undo 20261212050000_terms_version_2026_12_12.sql: the fallback goes back to 2026-10-27.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username, terms_accepted_at, terms_version)
  values (
    new.id,
    lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1))),
    now(),
    coalesce(nullif(left(new.raw_user_meta_data->>'terms_version', 32), ''), '2026-10-27')
  );
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

select public.unnote_migration('20261212050000_terms_version_2026_12_12.sql');
