#!/usr/bin/env node
/**
 * Fails when the newest iPhone production build on Expo failed or is stuck, so a stopped iPhone
 * pipeline emails the owner instead of passing quietly.
 *
 * Dec 7 2026: Expo's TestFlight workflow ran out of the free plan's CI minutes and failed in about a
 * second for 8 hours, the push fix's build (#629) included, and nothing here noticed. Builds now
 * start from GitHub (testflight-reach.mjs, which fails its job when a build fails), and this checks
 * the builds themselves every few hours, whoever started them.
 *
 *   node scripts/eas-watch.mjs [--grace-minutes 120]
 *
 * Reads `eas build:list --json` (needs EXPO_TOKEN). An errored or cancelled newest build fails; so
 * does one queued or building longer than the grace period, and output it can't read.
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'

const FAILED = new Set(['ERRORED', 'CANCELED', 'FAILURE'])
const RUNNING = new Set(['NEW', 'IN_QUEUE', 'IN_PROGRESS', 'PENDING_CANCEL'])

/** The builds out of `eas build:list --json`, whatever wrapper it uses. */
export function runsFrom(json) {
  if (Array.isArray(json)) return json
  for (const key of ['builds', 'runs', 'data', 'items']) if (Array.isArray(json?.[key])) return json[key]
  return []
}

const statusOf = r => String(r?.status ?? '').toUpperCase()
const startOf = r => Date.parse(r?.createdAt ?? r?.startedAt ?? r?.created_at ?? '')

/**
 * The verdict on the newest run: { ok, problem? }.
 * `now` and `graceMs` are passed in so the rule is testable.
 */
export function judge(runs, { now = Date.now(), graceMs = 120 * 60_000 } = {}) {
  const list = runs.filter(r => statusOf(r)).sort((a, b) => (startOf(b) || 0) - (startOf(a) || 0))
  if (!list.length) return { ok: false, problem: 'No iPhone builds could be read from Expo (output changed, or the token lost access).' }
  const newest = list[0]
  const status = statusOf(newest)
  if (FAILED.has(status)) {
    return { ok: false, problem: `The newest iPhone build on Expo ended ${status.toLowerCase()}, so it isn't reaching TestFlight. Open it on expo.dev (Builds) for the reason; a build the plan has no allowance left for fails this way too.` }
  }
  if (RUNNING.has(status) && Number.isFinite(startOf(newest)) && now - startOf(newest) > graceMs) {
    return { ok: false, problem: `The newest iPhone build on Expo has been ${status.toLowerCase().replace('_', ' ')} for over ${Math.round(graceMs / 60_000)} minutes.` }
  }
  return { ok: true }
}

function main() {
  const args = process.argv.slice(2)
  const i = args.indexOf('--grace-minutes')
  const graceMs = Number(i >= 0 ? args[i + 1] : '120') * 60_000
  const out = execFileSync('eas', ['build:list', '-p', 'ios', '-e', 'production', '--limit', '5', '--json', '--non-interactive'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 32 << 20 })
  const builds = runsFrom(JSON.parse(out))
  const verdict = judge(builds, { graceMs })
  const summary = line => process.env.GITHUB_STEP_SUMMARY && appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n')
  summary('### iPhone builds on Expo\n\n| Made | Build | Status |\n| --- | --- | --- |')
  for (const b of builds.slice(0, 5)) summary(`| ${String(b.createdAt ?? '?').slice(0, 16)} | ${b.appBuildVersion ?? '?'} | ${statusOf(b)} |`)
  if (!verdict.ok) {
    console.log(`::error::${verdict.problem}`)
    summary(`\n**${verdict.problem}**`)
    process.exit(1)
  }
  console.log('The newest iPhone build is fine.')
}

if (import.meta.url === `file://${process.argv[1]}`) main()
