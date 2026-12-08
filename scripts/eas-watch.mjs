#!/usr/bin/env node
/**
 * Fails when Expo's TestFlight workflow (.eas/workflows/testflight.yml) is failing, so a stopped
 * iPhone pipeline emails the owner instead of passing quietly.
 *
 * Dec 7 2026: Expo's free plan ran out of its 60 CI minutes for December. Every TestFlight run after
 * that failed in about a second ("Failed to start job: ... 60 minute limit reached"), for 8 hours,
 * including the run for #629 (the push fix). Nothing here noticed: testflight-reach.mjs only warned
 * that no iPhone build existed for the update.
 *
 *   node scripts/eas-watch.mjs [--workflow testflight.yml] [--grace-minutes 90]
 *
 * Reads `eas workflow:runs --json` (needs EXPO_TOKEN). A failed newest run fails; so does a run that
 * has been new or in progress longer than the grace period (a stuck queue), and output it can't read.
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'

const FAILED = new Set(['FAILURE', 'CANCELED', 'ACTION_REQUIRED'])
const RUNNING = new Set(['NEW', 'IN_PROGRESS', 'WAITING'])

/** The runs out of `eas workflow:runs --json`, whatever wrapper it uses. */
export function runsFrom(json) {
  if (Array.isArray(json)) return json
  for (const key of ['runs', 'workflowRuns', 'data', 'items']) if (Array.isArray(json?.[key])) return json[key]
  return []
}

const statusOf = r => String(r?.status ?? '').toUpperCase()
const startOf = r => Date.parse(r?.startedAt ?? r?.createdAt ?? r?.created_at ?? '')

/**
 * The verdict on the newest run: { ok, problem? }.
 * `now` and `graceMs` are passed in so the rule is testable.
 */
export function judge(runs, { now = Date.now(), graceMs = 90 * 60_000 } = {}) {
  const list = runs.filter(r => statusOf(r)).sort((a, b) => (startOf(b) || 0) - (startOf(a) || 0))
  if (!list.length) return { ok: false, problem: 'No TestFlight runs could be read from Expo (output changed, or the token lost access).' }
  const newest = list[0]
  const status = statusOf(newest)
  if (FAILED.has(status)) {
    return { ok: false, problem: `The newest TestFlight run on Expo ended ${status.toLowerCase()}. New iPhone builds aren't reaching TestFlight. Open it on expo.dev (Workflows) for the reason; "60 minute limit reached" means the free plan's CI minutes are used up.` }
  }
  if (RUNNING.has(status) && Number.isFinite(startOf(newest)) && now - startOf(newest) > graceMs) {
    return { ok: false, problem: `The newest TestFlight run on Expo has been ${status.toLowerCase().replace('_', ' ')} for over ${Math.round(graceMs / 60_000)} minutes.` }
  }
  return { ok: true }
}

function main() {
  const args = process.argv.slice(2)
  const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback }
  const workflow = opt('--workflow', 'testflight.yml')
  const graceMs = Number(opt('--grace-minutes', '90')) * 60_000
  const out = execFileSync('eas', ['workflow:runs', '--workflow', workflow, '--limit', '10', '--json', '--non-interactive'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  const runs = runsFrom(JSON.parse(out))
  const verdict = judge(runs, { graceMs })
  const summary = line => process.env.GITHUB_STEP_SUMMARY && appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n')
  summary(`### Expo ${workflow}\n\n| Started | Status |\n| --- | --- |`)
  for (const r of runs.slice(0, 5)) summary(`| ${String(r.startedAt ?? r.createdAt ?? '?').slice(0, 16)} | ${statusOf(r)} |`)
  if (!verdict.ok) {
    console.log(`::error::${verdict.problem}`)
    summary(`\n**${verdict.problem}**`)
    process.exit(1)
  }
  console.log(`The newest ${workflow} run is fine.`)
}

if (import.meta.url === `file://${process.argv[1]}`) main()
