-- Undo 20261214040000_terms_version_2026_12_13.sql: the fallback goes back to 2026-12-12.
-- no-test: only the fallback literal changes; the body is otherwise 20261028160200_terms_acceptance.sql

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
    coalesce(nullif(left(new.raw_user_meta_data->>'terms_version', 32), ''), '2026-12-12')
  );
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

select public.unnote_migration('20261214040000_terms_version_2026_12_13.sql');
