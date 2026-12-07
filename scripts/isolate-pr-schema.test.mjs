import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changesToUndo, downFileName, functionDefinition, functionNames, reapplyDefinitions } from './isolate-pr-schema.mjs'

const pending = [
  { pr: 564, migration: '20261206040000_chat_broadcast.sql' },
  { pr: 569, migration: '20261206060000_two_reminders.sql' },
  { pr: 569, migration: '20261206060000_two_reminders.sql' },
  { pr: 570, migration: '20261206070000_other.sql' },
]

test("undoes other open PRs' changes, newest first, each once", () => {
  const here = new Set(['20261206040000_chat_broadcast.sql'])
  assert.deepEqual(changesToUndo(pending, m => here.has(m)), [
    { pr: 570, migration: '20261206070000_other.sql' },
    { pr: 569, migration: '20261206060000_two_reminders.sql' },
  ])
})

test('keeps everything whose file is in the checkout (this PR, or merged into the base)', () => {
  assert.deepEqual(changesToUndo(pending, () => true), [])
  assert.deepEqual(changesToUndo([], () => false), [])
})

test('names the .down.sql of a migration', () => {
  assert.equal(downFileName('20261206060000_two_reminders.sql'), '20261206060000_two_reminders.down.sql')
})

const feedV2 = `-- club colors\nalter table public.clubs add column colors text[];\ncreate or replace function public.get_feed_span(p_start timestamptz)\nreturns jsonb language sql as $$ select '{"colors":1}'::jsonb; $$;\nselect public.note_migration('x');\n`

test('reads the function names a ledger entry touched', () => {
  assert.deepEqual(functionNames(['function:get_feed_span(timestamp with time zone)', 'table:clubs', 'function:public.report_user(uuid)']), ['get_feed_span', 'report_user'])
  assert.deepEqual(functionNames(undefined), [])
})

test('cuts out one whole function statement, and nothing around it', () => {
  const def = functionDefinition(feedV2, 'get_feed_span')
  assert.match(def, /^create or replace function public\.get_feed_span\(/)
  assert.match(def, /\$\$;$/)
  assert.doesNotMatch(def, /alter table|note_migration/)
  assert.equal(functionDefinition(feedV2, 'nope'), null)
})

// Dec 6 2026: undoing open PR #550 (feed coords) put get_feed_span back as it was before #550,
// which also dropped merged #560's club colors; club_colors.test.sql then failed on every PR.
test('redefines a function from a later merged migration after an undo reverted it', () => {
  const files = [
    { name: '20261201000000_old_feed.sql', sql: feedV2.replace('colors', 'old') },
    { name: '20261206060000_club_colors.sql', sql: feedV2 },
    { name: '20261206060000_club_colors.down.sql', sql: feedV2.replace('colors', 'down') },
  ]
  const undone = [{ pr: 550, migration: '20261206040000_feed_span_event_coords.sql', keys: ['function:get_feed_span(timestamp with time zone)'] }]
  const out = reapplyDefinitions(files, undone)
  assert.equal(out.length, 1)
  assert.equal(out[0].file, '20261206060000_club_colors.sql')
  assert.match(out[0].sql, /colors/)
})

test('leaves a function alone when no later checkout migration defines it', () => {
  const files = [{ name: '20261201000000_old_feed.sql', sql: feedV2 }]
  const undone = [{ pr: 550, migration: '20261206040000_feed_span_event_coords.sql', keys: ['function:get_feed_span(timestamp with time zone)'] }]
  assert.deepEqual(reapplyDefinitions(files, undone), [])
})
