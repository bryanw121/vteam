-- Terms and Privacy updated Dec 12 2026 (paid games, credits, points, notifications).
-- Google sign-in can't send `terms_version`, so handle_new_user falls back to the
-- current version: move that fallback to TERMS_VERSION in constants/legal.ts.
-- __tests__/termsVersion.test.ts fails when the two differ.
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

select public.note_migration('20261212050000_terms_version_2026_12_12.sql');
