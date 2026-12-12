-- App Review 1.2 (user-generated content): filter objectionable material before it posts.
-- One list (public.blocked_terms: hateful slurs, explicit sexual terms, "kill yourself"),
-- one check (text_is_objectionable) and one trigger function applied to every column players
-- write. Ordinary swearing is not on the list. A match raises 'objectionable_content'
-- (SQLSTATE PT422, HTTP 422), which the app shows as BLOCKED_WORDS_MESSAGE.
-- Only writes from signed-in players are checked (auth.uid() set): imports, cron jobs and the
-- service role are not. An update is checked only when that column changed, so old rows
-- stay editable.

create table if not exists public.blocked_terms (
  term text primary key check (term = lower(term) and term ~ '^[a-z ]+$')
);
alter table public.blocked_terms enable row level security;
-- No policies: clients can't read or write the list.

insert into public.blocked_terms (term) values
  ('nigger'), ('nigga'), ('sandnigger'), ('chink'), ('gook'), ('spic'), ('wetback'), ('kike'),
  ('beaner'), ('raghead'), ('towelhead'), ('zipperhead'), ('paki'),
  ('faggot'), ('fag'), ('dyke'), ('tranny'), ('shemale'),
  ('retard'), ('retarded'),
  ('cunt'), ('blowjob'), ('handjob'), ('cumshot'), ('gangbang'), ('porn'), ('rape'), ('raped'), ('raping'), ('rapist'),
  ('whore'), ('slut'),
  ('kill yourself'), ('kys'), ('heil hitler'), ('sieg heil')
on conflict (term) do nothing;

-- Lower case, common number and symbol swaps (n1gg3r), anything else a space. Each letter of a
-- term may repeat (niiigger), but a doubled letter stays doubled, so Niger doesn't match.
-- A term matches as a whole word, or with a plural s. Other endings are listed as their own
-- terms: an es/ed ending would turn spic into spices and spiced.
create or replace function public.text_is_objectionable(p_text text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.blocked_terms b,
           lateral (select ' ' || regexp_replace(translate(lower(coalesce(p_text, '')), '013457@$!', 'oieastasi'),
                                                 '[^a-z]+', ' ', 'g') || ' ' as t) n
     where n.t ~ (' ' || regexp_replace(b.term, '([a-z])', '\1+', 'g') || 's? ')
  )
$$;
revoke execute on function public.text_is_objectionable(text) from public, anon, authenticated;

-- BEFORE INSERT OR UPDATE trigger; TG_ARGV names the text columns to check.
create or replace function public.reject_objectionable_text()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  col text;
  v_new text;
begin
  if auth.uid() is null then
    return new;
  end if;
  foreach col in array tg_argv loop
    v_new := to_jsonb(new) ->> col;
    if tg_op = 'UPDATE' and v_new is not distinct from (to_jsonb(old) ->> col) then
      continue;
    end if;
    if public.text_is_objectionable(v_new) then
      raise exception 'objectionable_content' using errcode = 'PT422',
        hint = 'This contains words VTeam does not allow.';
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function public.reject_objectionable_text() from public, anon, authenticated;

drop trigger if exists zz_objectionable_text on public.messages;
create trigger zz_objectionable_text before insert or update on public.messages
  for each row execute function public.reject_objectionable_text('content');
drop trigger if exists zz_objectionable_text on public.event_comments;
create trigger zz_objectionable_text before insert or update on public.event_comments
  for each row execute function public.reject_objectionable_text('body');
drop trigger if exists zz_objectionable_text on public.club_posts;
create trigger zz_objectionable_text before insert or update on public.club_posts
  for each row execute function public.reject_objectionable_text('body');
drop trigger if exists zz_objectionable_text on public.club_post_comments;
create trigger zz_objectionable_text before insert or update on public.club_post_comments
  for each row execute function public.reject_objectionable_text('body');
drop trigger if exists zz_objectionable_text on public.tournament_comments;
create trigger zz_objectionable_text before insert or update on public.tournament_comments
  for each row execute function public.reject_objectionable_text('body');
drop trigger if exists zz_objectionable_text on public.events;
create trigger zz_objectionable_text before insert or update on public.events
  for each row execute function public.reject_objectionable_text('title', 'description');
drop trigger if exists zz_objectionable_text on public.tournaments;
create trigger zz_objectionable_text before insert or update on public.tournaments
  for each row execute function public.reject_objectionable_text('title', 'description');
drop trigger if exists zz_objectionable_text on public.tournament_teams;
create trigger zz_objectionable_text before insert or update on public.tournament_teams
  for each row execute function public.reject_objectionable_text('name');
drop trigger if exists zz_objectionable_text on public.clubs;
create trigger zz_objectionable_text before insert or update on public.clubs
  for each row execute function public.reject_objectionable_text('name', 'description');
drop trigger if exists zz_objectionable_text on public.club_poll_options;
create trigger zz_objectionable_text before insert or update on public.club_poll_options
  for each row execute function public.reject_objectionable_text('label');
drop trigger if exists zz_objectionable_text on public.profiles;
create trigger zz_objectionable_text before insert or update on public.profiles
  for each row execute function public.reject_objectionable_text('username', 'first_name', 'last_name', 'bio');

select public.note_migration('20261212060000_objectionable_text_filter.sql');
