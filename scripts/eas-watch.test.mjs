import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judge, runsFrom } from './eas-watch.mjs'

const now = Date.parse('2026-12-08T05:00:00Z')
const run = (status, createdAt) => ({ status, createdAt })

test('an errored newest build fails', () => {
  const v = judge([run('FINISHED', '2026-12-07T18:00:00Z'), run('ERRORED', '2026-12-08T04:20:00Z')], { now })
  assert.equal(v.ok, false)
  assert.match(v.problem, /expo\.dev/)
})

test('a newer finished build after a failed one passes', () => {
  assert.equal(judge([run('ERRORED', '2026-12-08T03:00:00Z'), run('FINISHED', '2026-12-08T04:00:00Z')], { now }).ok, true)
})

test('a build queued or in progress is fine until the grace period passes', () => {
  assert.equal(judge([run('IN_QUEUE', '2026-12-08T04:30:00Z')], { now }).ok, true)
  assert.equal(judge([run('IN_PROGRESS', '2026-12-08T02:00:00Z')], { now }).ok, false)
})

test('nothing readable fails rather than passing quietly', () => {
  assert.equal(judge([], { now }).ok, false)
  assert.equal(judge(runsFrom({ unexpected: true }), { now }).ok, false)
})

test('runsFrom takes a bare list or a wrapped one; status case does not matter', () => {
  assert.equal(runsFrom([run('finished', '2026-12-08T04:00:00Z')]).length, 1)
  assert.equal(runsFrom({ builds: [run('FINISHED', 'x')] }).length, 1)
  assert.equal(judge([run('errored', '2026-12-08T04:00:00Z')], { now }).ok, false)
})
