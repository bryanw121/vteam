// A pgTAP test that reads a pg_cron job must schedule it itself when it's missing: CI's test
// database is a schema-only copy of beta, and cron jobs are rows in cron.job, so a job is there
// only while the PR whose migration schedules it is the one being tested. On Dec 8 2026
// check_push_receipts_cron.test.sql passed on #638 and failed on every PR once #638 merged
// (the same pattern as Vault secrets, scripts/test-vault-secrets.test.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const TESTS = 'supabase/tests'

/** Pure: job names a test looks up in cron.job but never schedules. */
export function unscheduledJobs(sql) {
  // A test that passes with the job missing says so: `-- cron-missing-ok: <why>`.
  if (/--\s*cron-missing-ok:\s*\S/.test(sql)) return []
  const code = sql.replace(/--.*$/gm, '')
  const read = new Set()
  for (const m of code.matchAll(/from\s+cron\.job\b[^;]*?jobname\s*(?:=|in)\s*\(?\s*((?:'[a-z0-9_-]+'\s*,?\s*)+)/gi)) {
    for (const n of m[1].matchAll(/'([a-z0-9_-]+)'/gi)) read.add(n[1])
  }
  return [...read].filter(n => !new RegExp(`cron\\.schedule\\(\\s*'${n}'`).test(code))
}

test('finds a job read but not scheduled', () => {
  assert.deepEqual(unscheduledJobs("select ok(exists (select 1 from cron.job where jobname = 'a-job'), 'x');"), ['a-job'])
  assert.deepEqual(unscheduledJobs("perform cron.schedule('a-job', '* * * * *', 'select 1'); select 1 from cron.job where jobname = 'a-job';"), [])
  assert.deepEqual(unscheduledJobs("select command from cron.job where jobname in ('a', 'b')"), ['a', 'b'])
  assert.deepEqual(unscheduledJobs("-- cron-missing-ok: only checks no job deletes\nselect command from cron.job where jobname = 'a'"), [])
})

test('every pgTAP test schedules the cron jobs it reads', () => {
  const problems = []
  for (const f of readdirSync(TESTS).filter(n => n.endsWith('.test.sql'))) {
    const missing = unscheduledJobs(readFileSync(`${TESTS}/${f}`, 'utf8'))
    if (missing.length) problems.push(`${f}: schedule ${missing.join(', ')} in the test when it's missing (cron.schedule)`)
  }
  assert.deepEqual(problems, [])
})
