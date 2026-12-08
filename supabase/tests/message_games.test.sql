-- A game sent in chat (migration 20261208060000_message_games.sql): a member sends a message that
-- carries a game, the broadcast payload carries it, and deleting the game keeps the message's text.
begin;
select plan(4);

do $$
declare
  v_amy  uuid := tests.create_user('mg_amy');
  v_ben  uuid := tests.create_user('mg_ben');
  v_conv uuid := gen_random_uuid();
  g      uuid := tests.create_event(v_amy, now() + interval '2 days', 120, 12);
  v_msg  uuid := gen_random_uuid();
begin
  insert into public.conversations (id, type) values (v_conv, 'dm');
  insert into public.conversation_members (conversation_id, user_id) values (v_conv, v_amy), (v_conv, v_ben);

  perform tests.as_user(v_amy);
  insert into public.messages (id, conversation_id, sender_id, content, event_id)
  values (v_msg, v_conv, v_amy, 'Sand 6s · Sat, Dec 12, 6:30 PM https://vteamvolleyball.com/event/' || g, g);
  reset role;

  perform set_config('t.saved', (select event_id::text from public.messages where id = v_msg), true);
  perform set_config('t.g', g::text, true);

  perform tests.as_user(v_ben);
  perform set_config('t.ben_sees', (select event_id::text from public.messages where id = v_msg), true);
  reset role;

  delete from public.events where id = g;
  perform set_config('t.after', coalesce((select event_id::text from public.messages where id = v_msg), 'null'), true);
  perform set_config('t.text_kept', (select (content like 'Sand 6s%')::text from public.messages where id = v_msg), true);
end;
$$;

select is(current_setting('t.saved'), current_setting('t.g'), 'a member can send a message that carries a game');
select is(current_setting('t.ben_sees'), current_setting('t.g'), 'the other member reads the game on the message');
select is(current_setting('t.after'), 'null', 'deleting the game drops it from the message');
select is(current_setting('t.text_kept'), 'true', 'the message keeps its text when the game is deleted');

select * from finish();
rollback;
