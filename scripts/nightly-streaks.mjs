#!/usr/bin/env node
/**
 * One alert when a scheduled check stays red (#723). In December 2026 four phone checks were red for
 * a week, one of them since the day it was added; every night sent its own email, so nobody read
 * them, and the night a fifth caught the app crashing on open went past with the rest.
 *
 *   node scripts/nightly-streaks.mjs [--all]
 *
 * Every workflow on main with a `schedule:` is judged by its scheduled runs:
 *   - red on its last 2 finished runs: alerted once, then again after each further week;
 *   - no green run for 7 days (red on and off, or cancelled): alerted once, then weekly;
 *   - a job that says the app crashed (e2e/mobile/flows-verdict.mjs): alerted on the first red.
 * "Once" needs no stored state: something is due when it crossed its line after this workflow's own
 * previous run. An alert is this job failing, with one error line per check (GitHub emails the owner
 * once), and a phone alert too when the NTFY_TOPIC secret is set. `--all` lists every red check.
 */
import { appendFileSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const DAY = 86_400_000
const WEEK = 7 * DAY
/** A workflow whose newest scheduled run is older than this has stopped running. */
const STOPPED_MS = 8 * DAY
const SELF = 'nightly-streaks.yml'
const RED = new Set(['failure', 'timed_out', 'startup_failure'])
const CRASH = /\bCRASH\b|the app crashed/

/** Workflow files that run on a schedule (this one aside). */
export function scheduledWorkflows(files) {
  return files.filter(f => f.name !== SELF && /^on:[\s\S]*?^\s+schedule:/m.test(f.text)).map(f => f.name).sort()
}

/** Whether a line crossed at `at` (and again every week after) falls between the last look and now. */
export function dueSince(at, since, now) {
  if (!Number.isFinite(at) || at > now) return false
  if (at > since) return true
  return Math.floor((now - at) / WEEK) > Math.floor((since - at) / WEEK)
}

/**
 * One workflow's state from its scheduled runs, newest first: { red, streak, redSince, lastGreen, due, why }.
 * `runs`: { at (ms), conclusion, crash? }; only finished runs.
 */
export function judge(runs, { since, now }) {
  const done = runs.filter(r => r.conclusion === 'success' || RED.has(r.conclusion))
  const green = done.findIndex(r => r.conclusion === 'success')
  const streak = green < 0 ? done.length : green
  const lastGreen = green < 0 ? null : done[green].at
  const redSince = streak ? done[streak - 1].at : null
  const out = { red: streak > 0, streak, redSince, lastGreen, due: false, why: '' }
  if (!done.length) return out
  // Ran for one event and then stopped (the Nov 14 tournament recorder): old news, not a red check.
  if (now - runs[0].at > STOPPED_MS) return { ...out, red: false }
  if (streak >= 1 && done[0].crash) {
    out.why = 'the app crashed'
    out.due = dueSince(done[0].at, since, now)
    if (out.due) return out
  }
  if (streak >= 2) {
    out.why = `red ${streak} runs in a row`
    out.due = dueSince(done[streak - 2].at, since, now)
    return out
  }
  // Counted from the oldest run we can see when none was ever green.
  const quietFrom = lastGreen ?? runs[runs.length - 1].at
  if (runs[0].conclusion !== 'success' && now - quietFrom >= WEEK) {
    out.red = true
    out.why = 'no green run in 7 days'
    out.due = dueSince(quietFrom + WEEK, since, now)
  }
  return out
}

/**
 * Whether GitHub never ran the run's failing part: every job that didn't pass was cancelled before
 * any step ran ("The job was not acquired by Runner", macOS capacity). On Dec 17 and 18 2026 Safari's
 * job got no Mac runner two mornings running, and this check alerted "red 2 runs in a row. no error
 * line". Such a run says nothing about the app, so it's left out of streaks; a week of them still
 * alerts, as "no green run in 7 days".
 */
export function noRunner(jobs) {
  const bad = jobs.filter(j => j.conclusion !== 'success' && j.conclusion !== 'skipped')
  return bad.length > 0 && bad.every(j => j.conclusion === 'cancelled' && !(j.steps ?? []).some(s => s.conclusion && s.conclusion !== 'skipped'))
}

/** The first line worth reading among a failed job's annotations. */
export function errorLine(messages) {
  const useful = messages.map(m => m.split('\n')[0].trim()).filter(m => m && !/^Process completed with exit code|^The process .* failed with exit code/.test(m))
  return useful.find(m => CRASH.test(m)) ?? useful[0] ?? 'no error line; open the run'
}

const days = ms => { const d = Math.round(ms / DAY); return d < 1 ? 'today' : d === 1 ? '1 day' : `${d} days` }

/** "iPhone app: red 3 runs in a row (2 days, since a1b2c3d). <first error>" */
export function alertLine(c, now) {
  const since = c.redSince ? ` (${days(now - c.redSince)}${c.firstSha ? `, since ${c.firstSha.slice(0, 7)}` : ''})` : ''
  return `${c.name}: ${c.why}${since}. ${c.error}`
}

async function api(path) {
  const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/${path}`, {
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
  })
  if (!res.ok) throw new Error(`GitHub ${res.status} on ${path.split('?')[0]}`)
  return res.json()
}

async function failure(runId) {
  const { jobs } = await api(`actions/runs/${runId}/jobs?per_page=100`)
  const messages = []
  for (const j of jobs.filter(j => RED.has(j.conclusion)).slice(0, 4)) {
    const notes = await api(`check-runs/${j.id}/annotations?per_page=50`)
    messages.push(...notes.filter(a => a.annotation_level === 'failure').map(a => a.message))
  }
  return errorLine(messages)
}

async function main() {
  const now = Date.now()
  const dir = '.github/workflows'
  const names = scheduledWorkflows(readdirSync(dir).filter(f => /\.ya?ml$/.test(f)).map(name => ({ name, text: readFileSync(join(dir, name), 'utf8') })))
  const mine = await api(`actions/workflows/${SELF}/runs?status=completed&branch=main&per_page=1`).catch(() => ({ workflow_runs: [] }))
  const since = mine.workflow_runs[0] ? Date.parse(mine.workflow_runs[0].created_at) : 0
  const checks = []
  for (const file of names) {
    const { workflow_runs: raw } = await api(`actions/workflows/${file}/runs?branch=main&event=schedule&status=completed&per_page=50`)
    if (!raw.length) continue
    const runs = raw.map(r => ({ at: Date.parse(r.updated_at), conclusion: r.conclusion, id: r.id, sha: r.head_sha, url: r.html_url }))
    // Red runs up to the last green one: a run GitHub never gave a runner isn't counted (noRunner).
    for (const r of runs.slice(0, 6)) {
      if (r.conclusion === 'success') break
      if (RED.has(r.conclusion) && noRunner((await api(`actions/runs/${r.id}/jobs?per_page=100`)).jobs)) r.conclusion = 'no_runner'
    }
    const error = RED.has(runs[0].conclusion) ? await failure(runs[0].id) : runs[0].conclusion === 'no_runner' ? 'GitHub had no runner for it (not the app)' : ''
    runs[0].crash = CRASH.test(error)
    const verdict = judge(runs, { since, now })
    const done = runs.filter(r => r.conclusion === 'success' || RED.has(r.conclusion))
    checks.push({ ...verdict, name: raw[0].name, error, url: runs[0].url, firstSha: verdict.streak ? done[verdict.streak - 1].sha : null })
  }
  const red = checks.filter(c => c.red)
  const due = process.argv.includes('--all') ? red : red.filter(c => c.due)
  const summary = line => process.env.GITHUB_STEP_SUMMARY && appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n')
  summary(`### Scheduled checks: ${checks.length - red.length} of ${checks.length} green\n\n| Check | Runs red | First error |\n| --- | --- | --- |`)
  for (const c of red) summary(`| [${c.name}](${c.url}) | ${c.streak} | ${c.error.replaceAll('|', '\\|')} |`)
  for (const c of red) console.log(`${due.includes(c) ? 'ALERT' : 'red  '} ${alertLine({ ...c, why: c.why || 'red once' }, now)}`)
  if (!due.length) { console.log(`${checks.length} scheduled checks, ${red.length} red, nothing new to say.`); return }
  const lines = due.map(c => alertLine(c, now))
  for (const l of lines) console.log(`::error title=Check red::${l}`)
  if (process.env.NTFY_TOPIC) {
    await fetch('https://ntfy.sh/', {
      method: 'POST',
      body: JSON.stringify({ topic: process.env.NTFY_TOPIC, title: `vteam: ${due.length} check${due.length === 1 ? '' : 's'} red`, message: lines.join('\n'), priority: due.some(c => c.why === 'the app crashed') ? 5 : 3 }),
    }).catch(e => console.log(`The phone alert didn't go out: ${e.message}`))
  }
  process.exitCode = 1
}

if (import.meta.url === `file://${process.argv[1]}`) await main()
