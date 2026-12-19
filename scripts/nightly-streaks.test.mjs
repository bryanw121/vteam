import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alertLine, dueSince, errorLine, judge, scheduledWorkflows } from './nightly-streaks.mjs'

const DAY = 86_400_000
const now = Date.parse('2026-12-15T14:00:00Z')
const since = now - DAY
/** Runs from a string, newest first, one a day: o green, x red, c cancelled, ! red with a crash. */
const runs = s => [...s].map((k, i) => ({ at: now - i * DAY - 3_600_000, conclusion: k === 'o' ? 'success' : k === 'c' ? 'cancelled' : 'failure', crash: k === '!' }))
const at = (s, o = {}) => judge(runs(s), { since, now, ...o })

test('green, or red once, says nothing', () => {
  assert.equal(at('oooo').red, false)
  assert.deepEqual([at('xooo').red, at('xooo').due], [true, false])
})

test('the second red night in a row is said once, not again the next day', () => {
  assert.equal(at('xxoo').due, true)
  assert.equal(at('xxxo').due, false)
  assert.equal(at('xxxxxo').due, false)
})

test('a week later it is said again', () => {
  const quiet = [...Array(12)].map((_, n) => at('x'.repeat(n + 2) + 'o').due)
  assert.deepEqual(quiet.map((d, n) => (d ? n : -1)).filter(n => n >= 0), [0, 7])
})

test('a crash is said on its first night', () => {
  const v = at('!ooo')
  assert.deepEqual([v.due, v.why], [true, 'the app crashed'])
  assert.equal(judge(runs('!ooo'), { since: now - 1000, now }).due, false)
})

test('a check that never passed counts from its first run (TestFlight watch, Dec 8 to 15)', () => {
  const v = judge(runs('xxxxxxxx'), { since: 0, now })
  assert.deepEqual([v.red, v.streak, v.lastGreen, v.due], [true, 8, null, true])
})

test('a workflow that stopped running a month ago is not a red check', () => {
  const old = runs('xxxxx').map(r => ({ ...r, at: r.at - 31 * DAY }))
  assert.deepEqual([judge(old, { since, now }).red, judge(old, { since, now }).due], [false, false])
})

test('cancelled runs are no answer: a week without green is said', () => {
  assert.equal(at('ccccccoo').red, false)
  const v = at('cccccccco')
  assert.equal(v.why === 'no green run in 7 days' && v.red, true)
})

test('several runs a day: due only when the line was crossed since the last look', () => {
  const hourly = [1, 2, 30].map(h => ({ at: now - h * 3_600_000, conclusion: 'failure' }))
  // The second red was 2 hours ago.
  assert.equal(judge([...hourly.slice(0, 2), { at: now - 31 * 3_600_000, conclusion: 'success' }], { since, now }).due, true)
  // The second red was 30 hours ago, before the last look.
  assert.equal(judge([...hourly, { at: now - 33 * 3_600_000, conclusion: 'failure' }, { at: now - 40 * 3_600_000, conclusion: 'success' }], { since, now }).due, false)
  assert.equal(dueSince(now + 1, since, now), false)
})

test('the alert names the check, how long, the first commit and the real error', () => {
  assert.equal(errorLine(['Process completed with exit code 1.', 'sign-in flow failed; no signed-in shots']), 'sign-in flow failed; no signed-in shots')
  assert.equal(errorLine(['screenshots failed in guest-dark-large', 'CRASH on iPhone: the app crashed (SIGABRT).']), 'CRASH on iPhone: the app crashed (SIGABRT).')
  assert.equal(
    alertLine({ name: 'iPhone app', why: 'red 3 runs in a row', redSince: now - 2 * DAY, firstSha: 'a1b2c3d4e5', error: 'Failed: 03-intro-tour.' }, now),
    'iPhone app: red 3 runs in a row (2 days, since a1b2c3d). Failed: 03-intro-tour.',
  )
})

test('every scheduled workflow is watched, whatever is added later', () => {
  const files = [
    { name: 'a.yml', text: "name: A\non:\n  schedule:\n    - cron: '1 * * * *'\njobs: {}" },
    { name: 'b.yml', text: 'name: B\non:\n  pull_request:\njobs: {}' },
    { name: 'nightly-streaks.yml', text: "on:\n  schedule:\n    - cron: '1 * * * *'" },
  ]
  assert.deepEqual(scheduledWorkflows(files), ['a.yml'])
})

// Dec 19 2026: Safari's job got no Mac runner on Dec 17 and 18 and was alerted as "red 2 runs in a row. no error line".
test('a run GitHub never gave a runner is not red', async () => {
  const { noRunner } = await import('./nightly-streaks.mjs')
  const ok = { conclusion: 'success', steps: [{ conclusion: 'success' }] }
  assert.equal(noRunner([ok, { conclusion: 'cancelled', steps: [] }]), true)
  assert.equal(noRunner([ok, { conclusion: 'cancelled', steps: [{ conclusion: 'success' }, { conclusion: 'cancelled' }] }]), false, 'cancelled mid-run is a timeout, still red')
  assert.equal(noRunner([ok, { conclusion: 'failure', steps: [] }]), false)
  assert.equal(noRunner([ok]), false)
  // Left out of the streak: two no-runner mornings after a green one say nothing.
  const r = [{ at: now - 3_600_000, conclusion: 'no_runner' }, { at: now - DAY, conclusion: 'no_runner' }, { at: now - 2 * DAY, conclusion: 'success' }]
  assert.equal(judge(r, { since, now }).red, false)
})
