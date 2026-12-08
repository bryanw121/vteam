import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judge, runsFrom } from './eas-watch.mjs'

const now = Date.parse('2026-12-08T05:00:00Z')
const run = (status, startedAt) => ({ status, startedAt })

test('a failed newest run fails (Dec 7 2026: CI minutes used up)', () => {
  const v = judge([run('SUCCESS', '2026-12-07T18:00:00Z'), run('FAILURE', '2026-12-08T04:20:00Z')], { now })
  assert.equal(v.ok, false)
  assert.match(v.problem, /60 minute limit/)
})

test('a newer success after failures passes', () => {
  assert.equal(judge([run('FAILURE', '2026-12-08T03:00:00Z'), run('SUCCESS', '2026-12-08T04:00:00Z')], { now }).ok, true)
})

test('a run still going is fine until the grace period passes', () => {
  assert.equal(judge([run('IN_PROGRESS', '2026-12-08T04:30:00Z')], { now }).ok, true)
  assert.equal(judge([run('IN_PROGRESS', '2026-12-08T02:00:00Z')], { now }).ok, false)
})

test('nothing readable fails rather than passing quietly', () => {
  assert.equal(judge([], { now }).ok, false)
  assert.equal(judge(runsFrom({ unexpected: true }), { now }).ok, false)
})

test('runsFrom takes a bare list or a wrapped one; status case does not matter', () => {
  assert.equal(runsFrom([run('success', '2026-12-08T04:00:00Z')]).length, 1)
  assert.equal(runsFrom({ runs: [run('SUCCESS', 'x')] }).length, 1)
  assert.equal(judge([run('failure', '2026-12-08T04:00:00Z')], { now }).ok, false)
})
