-- #574: search terms are kept without a name, cleaned on the way in, and shown to admins only
-- once 3+ devices searched a term.
begin;
select plan(9);

select is(public.search_term_normalized('  Sand   Volleyball '), 'sand volleyball', 'lowercased, trimmed, spaces collapsed');
select is(public.search_term_normalized('ana@example.com'), null, 'an email is dropped');
select is(public.search_term_normalized('(512) 555-0199'), null, 'a phone number is dropped');
select is(public.search_term_normalized('www.example.com/x'), null, 'a link is dropped');
select is(public.search_term_normalized('a'), null, 'one character is dropped');

do $$
declare v_admin uuid := tests.create_user('st_admin');
begin
  perform public.note_search_term('Sand', 'all', 'austin', 4, 'device-aaaa-1');
  perform public.note_search_term('sand', 'all', 'austin', 0, 'device-aaaa-2');
  perform public.note_search_term('SAND ', 'all', 'austin', 9, 'device-aaaa-3');
  perform public.note_search_term('ana lee', 'all', 'austin', 2, 'device-aaaa-1');
  perform public.note_search_term('ana lee', 'all', 'austin', 2, 'device-aaaa-1');
  perform public.note_search_term('ana@example.com', 'all', 'austin', 0, 'device-aaaa-2');
  insert into public.app_admins (user_id) values (v_admin) on conflict do nothing;
  perform set_config('test.st_admin', v_admin::text, true);
end $$;

select is((select count(*)::int from public.search_terms), 5, 'the email was never saved');
select is((select results from public.search_terms where device = 'device-aaaa-2' and term = 'sand'), '0', 'result counts are kept as buckets');

select tests.as_user(current_setting('test.st_admin')::uuid);
select is(
  (select jsonb_agg(t->>'term') from jsonb_array_elements(public.admin_search_terms(current_date - 1, current_date + 1)->'terms') t),
  '["sand"]'::jsonb,
  'only terms seen on 3+ devices: one person searching a name twice never shows'
);
reset role;

select tests.as_user(tests.create_user('st_player'));
select throws_ok($$ select public.admin_search_terms(current_date, current_date) $$, '42501', null, 'players cannot read search terms');
reset role;

select * from finish();
rollback;
