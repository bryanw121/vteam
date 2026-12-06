import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changesToUndo, downFileName } from './isolate-pr-schema.mjs'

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
