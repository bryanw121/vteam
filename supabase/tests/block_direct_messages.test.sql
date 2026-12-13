begin;
select plan(3);

-- App Review 1.2 (Dec 12 2026): once Amy blocks Ben, Ben can't send her a direct message.
-- Amy can still write to him (her choice), and Ben's other chats are unaffected.
do $$
declare
  v_amy uuid := tests.create_user('bd_amy');
  v_ben uuid := tests.create_user('bd_ben');
  v_cat uuid := tests.create_user('bd_cat');
  v_ab uuid := gen_random_uuid();
  v_bc uuid := gen_random_uuid();
begin
  insert into public.conversations (id, type) values (v_ab, 'dm'), (v_bc, 'dm');
  insert into public.conversation_members (conversation_id, user_id) values (v_ab, v_amy), (v_ab, v_ben), (v_bc, v_ben), (v_bc, v_cat);
  insert into public.chat_silences (user_id, silenced_user_id) values (v_amy, v_ben);
  perform set_config('t.amy', v_amy::text, true);
  perform set_config('t.ben', v_ben::text, true);
  perform set_config('t.ab', v_ab::text, true);
  perform set_config('t.bc', v_bc::text, true);
end $$;

select set_config('request.jwt.claims', json_build_object('sub', current_setting('t.ben'), 'role', 'authenticated')::text, true);
select throws_ok(
  format($q$insert into public.messages (conversation_id, sender_id, content) values (%L, %L, 'hey')$q$, current_setting('t.ab'), current_setting('t.ben')),
  'PT403', 'blocked_by_recipient', 'a blocked player can''t message the person who blocked them');
select lives_ok(
  format($q$insert into public.messages (conversation_id, sender_id, content) values (%L, %L, 'hey')$q$, current_setting('t.bc'), current_setting('t.ben')),
  'their other direct chats still work');

select set_config('request.jwt.claims', json_build_object('sub', current_setting('t.amy'), 'role', 'authenticated')::text, true);
select lives_ok(
  format($q$insert into public.messages (conversation_id, sender_id, content) values (%L, %L, 'hi')$q$, current_setting('t.ab'), current_setting('t.amy')),
  'the blocker can still write');

select * from finish();
rollback;
