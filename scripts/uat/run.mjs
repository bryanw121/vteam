#!/usr/bin/env node
/**
 * vteam user acceptance test runner (docs/uat/README.md).
 *
 *   node scripts/uat/run.mjs dispatch [--ref main]
 *       Starts every automated layer that can be started on demand.
 *   node scripts/uat/run.mjs report --run docs/uat/runs/<date>.json [--since <ISO>] [--ci-run <id>]
 *       Reads each workflow's newest run (since --since), joins it with the manual results in
 *       the run file, and writes <run file>.md next to it: every case, every platform.
 *
 * Needs the GitHub CLI (`gh api`) with access to bryanw121/vteam.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import yaml from 'js-yaml'

const REPO = 'bryanw121/vteam'
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..')

/** Workflows UAT starts on demand. ci.yml runs on the UAT pull request instead (its e2e is PR-only). */
export const DISPATCH = [
  'integration.yml',
  'android-app.yml',
  'ios-app.yml',
  'ios-app-shots.yml',
  'mobile-browsers.yml',
  'production-watch.yml',
  'job-health.yml',
  'stability-nightly.yml',
  'server-health.yml',
  'feed-freshness.yml',
  'schema-drift.yml',
]

/** Which workflow proves each kind of `auto` reference. */
export const LAYER_WORKFLOW = {
  jest: 'ci.yml',
  e2e: 'ci.yml',
  rls: 'ci.yml',
  shots: 'ci.yml',
  pgtap: 'ci.yml',
  int: 'integration.yml',
  maestro: 'android-app.yml',
  ios: 'ios-app.yml',
}

const STATUS_RANK = { fail: 4, blocked: 3, pending: 2, pass: 1, skip: 0 }

function gh(args) {
  return JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }))
}

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : fallback
}

export function loadCases(file = path.join(ROOT, 'docs/uat/cases.yaml')) {
  return yaml.load(fs.readFileSync(file, 'utf8')).cases.filter(c => !c.retired)
}

function dispatch() {
  const ref = arg('ref', 'main')
  for (const wf of DISPATCH) {
    try {
      execFileSync('gh', ['api', '-X', 'POST', `repos/${REPO}/actions/workflows/${wf}/dispatches`, '-f', `ref=${ref}`])
      console.log(`started ${wf} on ${ref}`)
    } catch (e) {
      console.log(`could not start ${wf}: ${e.message.split('\n')[0]}`)
    }
  }
  console.log(`\nNow open a pull request from your UAT branch so ci.yml runs its full e2e, then:`)
  console.log(`node scripts/uat/run.mjs report --run docs/uat/runs/<date>.json --since ${new Date().toISOString()}`)
}

/** conclusion of a workflow's newest run since `since` (or of a given run id) */
function workflowResult(wf, since, runId, branch = 'main') {
  // The newest run on the build's branch (other branches' PR runs test other code).
  const run = runId
    ? gh([`repos/${REPO}/actions/runs/${runId}`])
    : (gh([`repos/${REPO}/actions/workflows/${wf}/runs?branch=${branch}&per_page=20`]).workflow_runs || []).find(
        r => !since || r.created_at >= since,
      )
  if (!run) return { status: 'pending', url: null, note: 'no run yet' }
  const c = run.conclusion
  const status = run.status !== 'completed' ? 'pending' : c === 'success' ? 'pass' : c === 'skipped' ? 'skip' : 'fail'
  return { status, url: run.html_url, note: `${run.event} ${run.head_branch} ${c ?? run.status}` }
}

/** Fold statuses: any fail wins, then blocked, pending, pass. */
export function worst(statuses) {
  return statuses.reduce((a, s) => (STATUS_RANK[s] > STATUS_RANK[a] ? s : a), 'skip')
}

/** Automated status for a case from the workflow results. */
export function autoStatus(c, results) {
  if (!c.auto.length) return null
  const wfs = new Set(c.auto.map(r => {
    const [layer, file] = r.split(':')
    return layer === 'workflow' ? file : LAYER_WORKFLOW[layer]
  }))
  return worst([...wfs].map(w => results[w]?.status ?? 'pending'))
}

const ICON = { pass: '✅', fail: '❌', blocked: '⛔', pending: '⏳', skip: '–' }

function report() {
  const runFile = arg('run')
  if (!runFile) throw new Error('--run docs/uat/runs/<date>.json is required')
  const run = JSON.parse(fs.readFileSync(runFile, 'utf8'))
  const since = arg('since', run.since)
  const ciRun = arg('ci-run', run.ciRun)
  const cases = loadCases()

  const results = {}
  for (const wf of new Set([...DISPATCH, ...Object.values(LAYER_WORKFLOW)])) {
    results[wf] = workflowResult(wf, wf === 'ci.yml' ? undefined : since, wf === 'ci.yml' ? ciRun : undefined, run.branch ?? 'main')
  }

  const rows = []
  const blockers = []
  const counts = { pass: 0, fail: 0, blocked: 0, pending: 0, skip: 0 }
  for (const c of cases) {
    const auto = autoStatus(c, results)
    const manual = run.manual?.[c.id] ?? {}
    const cells = ['ios', 'android', 'mweb', 'dweb'].map(p => {
      if (!c.platforms.includes(p)) return '·'
      const m = manual[p]
      const needsWalk = (c.manual ?? []).includes(p)
      const s = m?.status ?? (needsWalk ? 'pending' : auto ?? 'pending')
      return ICON[s]
    })
    const manualStatuses = Object.values(manual).map(m => m.status)
    const overall = worst([auto ?? 'skip', ...manualStatuses, ...((c.manual ?? []).filter(p => !manual[p]).map(() => 'pending'))])
    counts[overall]++
    if (c.priority === 'P0' && (overall === 'fail' || overall === 'blocked')) blockers.push(c)
    const notes = Object.entries(manual)
      .filter(([, m]) => m.note || m.issue)
      .map(([p, m]) => `${p}: ${m.note ?? ''}${m.issue ? ` (#${m.issue})` : ''}`)
      .join('; ')
    rows.push(`| ${c.id} | ${c.priority} | ${c.title} | ${auto ? ICON[auto] : '·'} | ${cells.join(' | ')} | ${ICON[overall]} | ${notes.replace(/\|/g, '/')} |`)
  }

  const md = [
    `# vteam UAT run ${run.date}`,
    '',
    `Build: \`${run.build ?? 'main'}\` · automated runs since ${since ?? '(newest)'}`,
    '',
    `**${counts.pass} pass · ${counts.fail} fail · ${counts.blocked} blocked · ${counts.pending} pending** of ${cases.length} cases`,
    '',
    '## Launch blockers (P0 failing or blocked)',
    blockers.length ? blockers.map(c => `- ${c.id} ${c.title}`).join('\n') : '- none',
    '',
    '## Automated layers',
    '| Workflow | Result | Run |',
    '| --- | --- | --- |',
    ...Object.entries(results).map(([w, r]) => `| ${w} | ${ICON[r.status]} ${r.note} | ${r.url ?? ''} |`),
    '',
    '## Cases',
    'Columns: automated, then iPhone app, Android app, phone browser, desktop browser (· = not on that platform), overall.',
    '',
    '| Case | Pri | Title | Auto | iOS | Android | Phone web | Desktop | Overall | Notes |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    run.findings?.length ? '## Findings\n' + run.findings.map(f => `- **${f.severity}** ${f.title}${f.issue ? ` (#${f.issue})` : ''}: ${f.detail}`).join('\n') : '',
  ].join('\n')

  const out = runFile.replace(/\.json$/, '.md')
  fs.writeFileSync(out, md + '\n')
  console.log(`wrote ${out}: ${JSON.stringify(counts)}, ${blockers.length} launch blocker(s)`)
}

const cmd = process.argv[2]
if (cmd === 'dispatch') dispatch()
else if (cmd === 'report') report()
else if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('usage: node scripts/uat/run.mjs dispatch [--ref main] | report --run docs/uat/runs/<date>.json [--since ISO] [--ci-run id]')
}
