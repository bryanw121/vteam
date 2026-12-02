import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findDestructive, ledgerProblems, needsScenario } from './migration-safety.mjs'

test('additive migrations pass', () => {
  assert.deepEqual(findDestructive(`
    create table if not exists public.foo (id bigint primary key, name text);
    alter table public.events add column if not exists surface text;
    alter table public.events add column level text not null default 'all';
    create index if not exists foo_name on public.foo (name);
    grant select on public.foo to anon;
  `), [])
})

test('destructive statements are flagged', () => {
  const p = findDestructive(`
    alter table public.events drop column price;
    alter table public.events rename column title to name;
    alter table public.events alter column max_attendees type bigint;
    alter table public.events alter column location set not null;
    alter table public.events add column region text not null;
  `)
  assert.equal(p.length, 5)
  assert.match(p.join('\n'), /drops an object/)
  assert.match(p.join('\n'), /renames something/)
  assert.match(p.join('\n'), /changes a column type/)
  assert.match(p.join('\n'), /makes a column required/)
  assert.match(p.join('\n'), /required column without a default/)
})

test('function bodies and comments are ignored', () => {
  assert.deepEqual(findDestructive(`
    -- drop table old_stuff (that was last week)
    create or replace function public.f() returns void language plpgsql as $fn$
    begin
      create temp table t (x int);
      drop table t;
    end $fn$;
  `), [])
})

test('drop-and-recreate in the same file is a replacement, not a removal', () => {
  assert.deepEqual(findDestructive(`
    drop policy if exists "Members read" on public.clubs;
    create policy "Members read" on public.clubs for select using (true);
    drop trigger if exists trg_x on public.events;
    create trigger trg_x after insert on public.events for each row execute function public.f();
  `), [])
  assert.equal(findDestructive('drop policy if exists "Members read" on public.clubs;').length, 1)
})

test('a contract marker opts out', () => {
  assert.deepEqual(findDestructive(`
    -- contract: no deployed code reads events.legacy_flag since #120
    alter table public.events drop column legacy_flag;
  `), [])
})

test('a migration records itself and its rollback un-records it (#439)', () => {
  const name = '20261203000000_new_thing.sql'
  const up = `create table public.x (id int);\nselect public.note_migration('${name}');`
  const down = `select public.unnote_migration('${name}');\ndrop table public.x;`
  assert.deepEqual(ledgerProblems(name, up, down), [])
  assert.match(ledgerProblems(name, 'create table public.x (id int);', down).join(), /does not record itself/)
  assert.match(ledgerProblems(name, up, 'drop table public.x;').join(), /does not un-record it/)
  // Another file's name doesn't count.
  assert.match(ledgerProblems(name, `select public.note_migration('20261203000001_other.sql');`, down).join(), /does not record itself/)
  // Files from before the ledger are left alone.
  assert.deepEqual(ledgerProblems('20261129010000_ingest_schelagg_rows.sql', 'create function f()', ''), [])
})

test('a function change ships with a pgTAP scenario, or says why not', () => {
  const fn = 'create or replace function public.apply_point_event() returns trigger language plpgsql as $$ begin return null; end $$;'
  assert.equal(needsScenario(fn, false), true)
  assert.equal(needsScenario(fn, true), false)
  assert.equal(needsScenario(`-- no-test: a rename only, behaviour unchanged\n${fn}`, false), false)
  assert.equal(needsScenario('alter table public.events add column x text;', false), false)
  assert.equal(needsScenario('-- create or replace function in a comment\nselect 1;', false), false)
})
