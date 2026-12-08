-- A game sent in chat (Dec 8 2026). Share on a game page sends it to vteam people first, like
-- sending a reel: the message carries the game, and the chat draws it as a card with Join.
-- `content` still holds the game's line and link, so older app builds, the chat list preview and
-- push notifications read it as plain text. A deleted game leaves the text and drops the card.
alter table public.messages
  add column if not exists event_id uuid references public.events (id) on delete set null;

create index if not exists messages_event_id_idx on public.messages (event_id) where event_id is not null;

comment on column public.messages.event_id is
  'A game sent in chat: the app draws it as a game card. content keeps a text copy for older builds and previews.';

select public.note_migration('20261208060000_message_games.sql');
