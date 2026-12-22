import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, jobsOfOtherPrs, renderSummary, EXPECTATIONS, MAX_FAILURES_24H } from './job-health.mjs'

const NOW = Date.parse('2026-11-10T23:40:00Z')
const ago = ms => new Date(NOW - ms).toISOString()
const MIN = 60_000

/** One healthy row per expected job for `project`. */
function healthy(project) {
  return Object.entries(EXPECTATIONS)
    .filter(([, e]) => !e.only || e.only === project)
    .map(([job]) => ({ check_name: `cron: ${job}`, ok: true, last_ok_at: ago(5 * MIN), failures_24h: 0, detail: 'active' }))
}

test('every expected job healthy passes, on live and on beta (kudos-reminders is live only)', () => {
  for (const project of ['live', 'beta']) {
    const rows = [
      ...healthy(project),
      { check_name: 'points: unpaid attendees', ok: true, last_ok_at: null, failures_24h: 0, detail: '0 attendees in 0 events' },
      { check_name: 'pg_net: responses', ok: true, last_ok_at: ago(MIN), failures_24h: 0, detail: '0 of 4 failed in 24h' },
    ]
    const out = evaluate(project, rows, { now: NOW })
    assert.deepEqual(out.filter(r => !r.ok), [], project)
  }
  assert.equal(healthy('beta').some(r => r.check_name === 'cron: kudos-reminders'), false)
})

test('a job without a recent success fails, with its age', () => {
  const rows = healthy('live').map(r => r.check_name === 'cron: award-event-points' ? { ...r, last_ok_at: ago(90 * MIN) } : r)
  const bad = evaluate('live', rows, { now: NOW }).filter(r => !r.ok)
  assert.equal(bad.length, 1)
  assert.equal(bad[0].check, 'cron: award-event-points')
  assert.match(bad[0].detail, /last success 1.5 h ago; 0 failed in 24h \(no successful run within 45 min\)/)
})

test('a job that never succeeded, an inactive job and one failing on and off all fail', () => {
  const rows = healthy('live').map(r => {
    if (r.check_name === 'cron: event-reminders') return { ...r, last_ok_at: null }
    if (r.check_name === 'cron: prune-rate-limits') return { ...r, ok: false, detail: 'inactive' }
    if (r.check_name === 'cron: ingest-schelagg-feed') return { ...r, failures_24h: MAX_FAILURES_24H }
    return r
  })
  const bad = evaluate('live', rows, { now: NOW }).filter(r => !r.ok).map(r => r.check).sort()
  assert.deepEqual(bad, ['cron: event-reminders', 'cron: ingest-schelagg-feed', 'cron: prune-rate-limits'])
})

test('a cron job with no expectation fails, and so does an expected job that is missing', () => {
  const rows = [...healthy('beta').filter(r => r.check_name !== 'cron: prune-app-events'), { check_name: 'cron: new-job', ok: true, last_ok_at: ago(MIN), failures_24h: 0 }]
  const bad = evaluate('beta', rows, { now: NOW }).filter(r => !r.ok)
  assert.deepEqual(bad.map(r => r.check).sort(), ['cron: new-job', 'cron: prune-app-events'])
  assert.match(bad.find(r => r.check === 'cron: new-job').detail, /no expectation/)
})

test('a live-only job showing up on beta has no expectation there', () => {
  const rows = [...healthy('beta'), { check_name: 'cron: kudos-reminders', ok: true, last_ok_at: ago(MIN), failures_24h: 0 }]
  assert.deepEqual(evaluate('beta', rows, { now: NOW }).filter(r => !r.ok).map(r => r.check), ['cron: kudos-reminders'])
})

test('expectations-only mode checks the job list and nothing else', () => {
  const stale = healthy('beta').map(r => ({ ...r, last_ok_at: ago(48 * 60 * MIN) }))
  const rows = [...stale, { check_name: 'points: unpaid attendees', ok: false, failures_24h: 3, detail: '3 attendees in 1 events' }]
  assert.deepEqual(evaluate('beta', rows, { now: NOW, expectationsOnly: true }), [])
  const withNew = [...rows, { check_name: 'cron: new-job', ok: true, last_ok_at: ago(MIN), failures_24h: 0 }]
  assert.deepEqual(evaluate('beta', withNew, { now: NOW, expectationsOnly: true }).map(r => r.check), ['cron: new-job'])
})

test('unpaid attendees and failing webhook calls fail; stale feeds only inform', () => {
  const rows = [
    ...healthy('live'),
    { check_name: 'points: unpaid attendees', ok: false, last_ok_at: null, failures_24h: 4, detail: '4 attendees in 2 events' },
    { check_name: 'pg_net: responses', ok: false, last_ok_at: ago(5 * 60 * MIN), failures_24h: 5, detail: '5 of 9 failed in 24h' },
    { check_name: 'feed: external_sessions', ok: true, last_ok_at: ago(30 * 60 * MIN), failures_24h: 0, detail: '64 rows' },
  ]
  const out = evaluate('live', rows, { now: NOW })
  assert.deepEqual(out.filter(r => !r.ok).map(r => r.check), ['points: unpaid attendees', 'pg_net: responses'])
  const feed = out.find(r => r.check === 'feed: external_sessions')
  assert.equal(feed.ok, true)
  assert.equal(feed.info, true)
  assert.match(feed.detail, /30\.0 h ago/)
})

test('a couple of failed webhook calls in a day do not page', () => {
  const rows = [...healthy('live'), { check_name: 'pg_net: responses', ok: false, last_ok_at: ago(MIN), failures_24h: 2, detail: '2 of 40 failed in 24h' }]
  assert.deepEqual(evaluate('live', rows, { now: NOW }).filter(r => !r.ok), [])
})

test('the summary names each failing check and how to read the error', () => {
  const md = renderSummary({
    live: [{ check: 'cron: award-event-points', ok: false, detail: 'points | after games' }],
    beta: [{ check: 'feed: external_sessions', ok: true, info: true, detail: 'newest row 5 min ago' }],
  })
  assert.match(md, /❌ 1 failing/)
  assert.match(md, /\| ❌ \| `cron: award-event-points` \| points \\\| after games \|/)
  assert.match(md, /ℹ️ \| `feed: external_sessions`/)
  assert.match(md, /cron\.job_run_details/)
  assert.match(renderSummary({ live: [] }), /✅ all healthy/)
})

test('app crashes (#316) pass or fail as job_health() judged them, with its counts', () => {
  const quiet = { check_name: 'app: crashes', ok: true, last_ok_at: null, failures_24h: 2, detail: '2 crashes from 1 people in 24h; 0 in 3h' }
  const spike = { ...quiet, ok: false, failures_24h: 9, detail: '9 crashes from 4 people in 24h; 3 in 3h' }
  const [a] = evaluate('live', [quiet], { now: NOW }).filter(r => r.check === 'app: crashes')
  const [b] = evaluate('live', [spike], { now: NOW }).filter(r => r.check === 'app: crashes')
  assert.equal(a.ok, true)
  assert.equal(b.ok, false)
  assert.match(b.detail, /4 people in 24h; 3 in 3h/)
  assert.equal(evaluate('beta', [spike], { now: NOW, expectationsOnly: true }).some(r => r.check === 'app: crashes'), false)
})

test('beta runs some timers less often, so it gets their longer limit (live keeps its own)', () => {
  const late = project => healthy(project).map(r => r.check_name === 'cron: sample-app-online' ? { ...r, last_ok_at: ago(40 * MIN) } : r)
  assert.equal(evaluate('beta', late('beta'), { now: NOW }).find(r => r.check === 'cron: sample-app-online').ok, true)
  assert.equal(evaluate('live', late('live'), { now: NOW }).find(r => r.check === 'cron: sample-app-online').ok, false)
  const stale = healthy('beta').map(r => r.check_name === 'cron: sample-app-online' ? { ...r, last_ok_at: ago(2 * 60 * MIN) } : r)
  const row = evaluate('beta', stale, { now: NOW }).find(r => r.check === 'cron: sample-app-online')
  assert.equal(row.ok, false)
  assert.match(row.detail, /1\.3 h/)
})

test('a job another open PR is testing on beta is noted, not failed; the PR adding it still needs an entry', () => {
  const BASE = Object.fromEntries(Object.entries(EXPECTATIONS).filter(([job]) => job !== 'payment-holds'))
  const rows = [
    ...healthy('beta').filter(r => r.check_name !== 'cron: payment-holds'),
    { check_name: 'cron: payment-holds', ok: true, last_ok_at: ago(MIN), failures_24h: 0 },
  ]
  const pending = [{ pr: 449, migration: 'x.sql', keys: ['cron:payment-holds', 'table:payment_stores'] }]
  const others = jobsOfOtherPrs(pending, 447)
  const fromOther = evaluate('beta', rows, { expectationsOnly: true, otherPrJobs: others, expectations: BASE })
  assert.ok(fromOther.every(r => r.ok))
  assert.match(fromOther.find(r => r.check === 'cron: payment-holds').detail, /#449/)
  const own = evaluate('beta', rows, { expectationsOnly: true, otherPrJobs: jobsOfOtherPrs(pending, 449), expectations: BASE })
  assert.equal(own.find(r => r.check === 'cron: payment-holds').ok, false)
})

test('the database alerts use the same job limits as this script (#health-alerts)', async () => {
  const { readFileSync, readdirSync } = await import('node:fs')
  // The newest migration that writes the full list (a migration adding a job carries it, #673).
  const file = readdirSync('supabase/migrations').filter(f => !f.endsWith('.down.sql') && f.endsWith('.sql')).sort()
    .filter(f => readFileSync(`supabase/migrations/${f}`, 'utf8').includes('insert into public.alert_job_expectations')).pop()
  const sql = readFileSync(`supabase/migrations/${file}`, 'utf8')
  const seeded = Object.fromEntries([...sql.matchAll(/\('([a-z0-9-]+)', (\d+)\)/g)].map(m => [m[1], Number(m[2])]))
  const expected = Object.fromEntries(Object.entries(EXPECTATIONS).map(([job, e]) => [job, e.maxAgeMs / 60_000]))
  assert.deepEqual(seeded, expected)
})

test('a new daily job is not late before its first run could have happened (Dec 22 2026)', () => {
  const added = Date.parse('2026-12-22T12:00:00Z')
  const expectations = { 'new-daily': { maxAgeMs: 26 * 3_600_000, since: new Date(added).toISOString(), what: 'x' } }
  const rows = [{ check_name: 'cron: new-daily', ok: true, last_ok_at: null, failures_24h: 0 }]
  const ok = hours => evaluate('live', rows, { now: added + hours * 3_600_000, expectations })[0].ok
  assert.equal(ok(3), true)
  assert.equal(ok(27), false)
})
