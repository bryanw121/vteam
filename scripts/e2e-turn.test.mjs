import { test } from 'node:test'
import assert from 'node:assert/strict'
import { jobsAhead, jobName } from './e2e-turn.mjs'

const jobs = [
  { id: 30, name: 'E2E (chat)', status: 'in_progress' },
  { id: 10, name: 'E2E (chat)', status: 'in_progress' },
  { id: 20, name: 'E2E (chat)', status: 'completed' },
  { id: 5, name: 'E2E (events)', status: 'in_progress' },
  { id: 40, name: 'E2E (chat)', status: 'in_progress' },
]

// Dec 6 2026: a concurrency group cancelled the middle of three waiting PRs' shards.
test('waits only for older running jobs of the same shard, oldest first', () => {
  assert.deepEqual(jobsAhead(40, jobName('chat'), jobs).map(j => j.id), [10, 30])
  assert.deepEqual(jobsAhead(10, jobName('chat'), jobs), [])
})

test('two jobs that start together never wait for each other', () => {
  const a = jobsAhead(30, 'E2E (chat)', jobs).map(j => j.id)
  const b = jobsAhead(10, 'E2E (chat)', jobs).map(j => j.id)
  assert.ok(!(a.includes(10) && b.includes(30)))
})
