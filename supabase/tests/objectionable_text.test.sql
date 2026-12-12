begin;
select plan(9);

-- App Review 1.2: players can't post hateful slurs, explicit sexual terms or "kill yourself"
-- anywhere they write text (Dec 12 2026). Ordinary words that contain a term still post.

select ok(public.text_is_objectionable('n1gg3r'), 'number swaps are caught');
select ok(public.text_is_objectionable('niiiigger'), 'stretched letters are caught');
select ok(public.text_is_objectionable('just kill   yourself'), 'phrases match across extra spaces');
select ok(not public.text_is_objectionable('Spices, grapes, a therapist in Scunthorpe'), 'words that contain a term are fine');
select ok(not public.text_is_objectionable('Niger and Nigeria'), 'a single letter is not read as a doubled one');
select ok(not public.text_is_objectionable('good game, nice spike'), 'ordinary text is fine');

do $$
declare
  v_amy uuid := tests.create_user('ot_amy');
  g uuid := tests.create_event(v_amy, now() + interval '2 days');
begin
  perform set_config('t.g', g::text, true);
  perform set_config('t.amy', v_amy::text, true);
  -- Old rows stay editable: an imported or older title isn't checked unless it changes.
  update public.events set title = 'retarded name' where id = g;
end $$;

select set_config('request.jwt.claims', json_build_object('sub', current_setting('t.amy'), 'role', 'authenticated')::text, true);

select throws_ok(
  format($q$insert into public.event_comments (event_id, user_id, body) values (%L, %L, 'you fag')$q$,
         current_setting('t.g'), current_setting('t.amy')),
  'PT422', 'objectionable_content', 'a signed-in player''s comment with a slur is refused');

select lives_ok(
  format($q$update public.events set location = 'Court 2' where id = %L$q$, current_setting('t.g')),
  'an update that leaves the checked text alone still saves');

select lives_ok(
  format($q$insert into public.event_comments (event_id, user_id, body) values (%L, %L, 'see you there')$q$,
         current_setting('t.g'), current_setting('t.amy')),
  'an ordinary comment posts');

select * from finish();
rollback;
