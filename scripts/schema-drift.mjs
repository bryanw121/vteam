#!/usr/bin/env node
/**
 * Fails when the live and beta Supabase projects' schemas differ.
 *
 * Both projects expose public.schema_fingerprint() (migration
 * 20261026100000_schema_fingerprint.sql): an md5 per schema object (tables,
 * columns, constraints, indexes, views, functions, triggers, policies, grants,
 * realtime publication, storage buckets, cron jobs, reference-table rows). This
 * calls it on both with their public anon keys and prints every object that is
 * missing on one side or defined differently.
 *
 * Beta may run ahead of live on purpose, to test an open PR's migration: such
 * changes are applied with beta_meta.apply_pr_migration(), which records the
 * fingerprint keys they changed in a beta-only ledger (read here through
 * public.schema_pending_changes()). Those keys are allowed to differ while the
 * PR is open. Once the PR is merged its migration must be on live too; once it
 * is closed without merging, beta must be rolled back (beta_meta.rollback_pr).
 *
 * Runs in CI on every PR/push (Web build job) and daily (schema-drift.yml).
 *
 * `--ready <sha>` (#245) answers one question for a deploy: is every migration that
 * this commit's merged PRs brought already on live? It looks only at ledger PRs that
 * are merged and whose merge commit is in <sha>'s history, compares just their
 * objects, and with `--wait <minutes>` polls every 2 minutes until live has them
 * (schema-ready.yml, the "Live schema ready" check Vercel waits on). Read-only.
 * See docs/agents/ops.md, "Schema migrations".
 *
 * Migration files (#439 guard): every migration from 20261202240000 on records itself in
 * public.applied_migrations (note_migration), and older ones were recorded when the ledger began.
 * A file in the checkout that beta hasn't recorded fails here on every run; one live hasn't
 * recorded fails on main and daily, and holds the deploy (--ready). #439's migration was merged
 * and applied nowhere for days because only ledger PRs were checked.
 *
 * The anon keys are public by design (they ship in every client bundle).
 */

import { diffFingerprints as diffFingerprintMaps } from './lib/fingerprintDiff.mjs'

const PROJECTS = {
  live: {
    url: process.env.LIVE_SUPABASE_URL || 'https://rmelsdqgrpfjzqisycdl.supabase.co',
    key: process.env.LIVE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJtZWxzZHFncnBmanpxaXN5Y2RsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQwNDU5NTYsImV4cCI6MjA4OTYyMTk1Nn0.rGzfRBxg16pC4L8YqP0PF81MDweamPzqj1Y-6zFkoDU',
  },
  beta: {
    url: process.env.BETA_SUPABASE_URL || 'https://uifolvbwtrbcmfrvelnl.supabase.co',
    key: process.env.BETA_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVpZm9sdmJ3dHJiY21mcnZlbG5sIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5NTY2OTUsImV4cCI6MjEwODUzMjY5NX0.8CcvfSOI3LNZ8KQ9OadOyN2dVy8lYiBeSVFzfC5ihh8',
  },
}

/**
 * Differences that are intentional. Keep this list short and explain each one.
 * Keys are fingerprint keys; the value says which project may have it alone.
 */
const ALLOWED = {
  // Sends kudos reminder notifications to real attendees; beta must never notify anyone.
  'cron:kudos-reminders': 'live',
}

/**
 * Worth trying again: the database was busy, not wrong. Beta is shared with every PR's e2e
 * suite, and under that load schema_fingerprint() can pass the anon role's statement timeout
 * (Postgres 57014) or the gateway can answer 502-504. Anything else is a real failure.
 */
export function isTransient(status, body = '') {
  return [502, 503, 504].includes(status) || /"code":"57014"|statement timeout/.test(body)
}

/** Waits between attempts (ms): 4 tries in all, about 35 s at most. */
export const RETRY_DELAYS_MS = [5_000, 10_000, 20_000]

async function rpc(name, fn, { delays = RETRY_DELAYS_MS, fetchImpl = fetch, sleep = (ms) => new Promise(r => setTimeout(r, ms)) } = {}) {
  const { url, key } = PROJECTS[name]
  for (let attempt = 0; ; attempt++) {
    let status = 0, body = ''
    try {
      const res = await fetchImpl(`${url}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(30_000),
      })
      if (res.ok) return res.json()
      status = res.status
      body = (await res.text()).slice(0, 300)
    } catch (e) {
      body = String(e?.message ?? e) // network error or our own 30 s timeout: also worth a retry
      status = 503
    }
    if (attempt >= delays.length || !isTransient(status, body)) throw new Error(`${name}: ${fn} HTTP ${status}: ${body}`)
    console.log(`${name}: ${fn} was busy (HTTP ${status}); trying again in ${delays[attempt] / 1000} s`)
    await sleep(delays[attempt])
  }
}
export { rpc as callRpc, PROJECTS }

/** Pure: the list of differences between two fingerprints, minus ALLOWED ones. */
export function diffFingerprints(live, beta, allowed = ALLOWED) {
  return diffFingerprintMaps(live, beta, { allowed, leftLabel: 'live', rightLabel: 'beta' })
}

const REPO = process.env.GITHUB_REPOSITORY || 'bryanw121/vteam'

/** { [pr]: 'open' | 'merged' | 'closed' | 'unknown' } for the PRs in the ledger. */
async function prStates(prs) {
  const headers = { accept: 'application/vnd.github+json' }
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const out = {}
  for (const pr of prs) {
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/pulls/${pr}`, { headers, signal: AbortSignal.timeout(15_000) })
      if (!res.ok) { out[pr] = 'unknown'; continue }
      const j = await res.json()
      out[pr] = j.merged_at ? 'merged' : j.state === 'open' ? 'open' : 'closed'
    } catch { out[pr] = 'unknown' }
  }
  return out
}

/**
 * Pure: everything wrong (errors) or worth knowing (notes) about live vs beta,
 * given beta's ledger of PR changes and those PRs' states.
 */
export function evaluate({ live, beta, pending = [], states = {}, allowed = ALLOWED }) {
  const errors = []
  const notes = []
  const owned = new Map() // fingerprint key -> PR that may change it on beta
  for (const p of pending) {
    const state = states[p.pr] ?? 'unknown'
    const differs = p.keys.filter(k => live[k] !== beta[k])
    if (state === 'open') {
      for (const k of p.keys) owned.set(k, p.pr)
      notes.push(`beta carries open PR #${p.pr}'s migration ${p.migration} (${p.keys.length} object(s))`)
    } else if (state === 'merged') {
      if (differs.length) errors.push(`PR #${p.pr} is merged but its migration ${p.migration} is not on live yet (${differs.length} object(s) differ): apply it to live, then run beta_meta.complete_pr(${p.pr}) on beta`)
      else notes.push(`PR #${p.pr} is merged and live matches: run beta_meta.complete_pr(${p.pr}) on beta to clear its ledger entry`)
    } else if (state === 'closed') {
      errors.push(`PR #${p.pr} was closed without merging but beta still has its migration ${p.migration}: run beta_meta.rollback_pr(${p.pr}) on beta`)
    } else {
      errors.push(`beta's ledger names PR #${p.pr} (${p.migration}), which could not be found: roll it back with beta_meta.rollback_pr(${p.pr}) if it is not a real PR`)
    }
  }
  const drift = diffFingerprints(live, beta, allowed).filter(d => !owned.has(d.key))
  for (const d of drift) errors.push(`${d.key} (${d.kind})`)
  return { errors, notes, drift }
}

/**
 * Pure (#245): the merged PRs, in this commit's history, whose migration is not (fully) on live.
 * `merged` maps PR number -> true when it is merged into the commit being deployed.
 * With `liveNames` (live's migration ledger, #596) a migration is on live when live recorded it:
 * a ~1 ms read instead of two 0.3 s fingerprints. `objects` counts differing fingerprint keys
 * when fingerprints are given, else '?'. Without `liveNames` (no ledger yet) fingerprints decide.
 */
export function readiness({ live, beta, pending = [], merged = {}, liveNames = null }) {
  const missing = []
  const onLive = liveNames ? new Set(liveNames) : null
  for (const p of pending) {
    if (!merged[p.pr]) continue
    const differs = live && beta ? p.keys.filter(k => live[k] !== beta[k]).length : '?'
    const absent = onLive ? !onLive.has(p.migration) : differs !== '?' && differs > 0
    if (absent) missing.push({ pr: p.pr, migration: p.migration, objects: differs })
  }
  return { ready: missing.length === 0, missing }
}

/** PR number -> true when it is merged and its merge commit is in `sha`'s history. */
async function mergedInto(prs, sha) {
  const headers = { accept: 'application/vnd.github+json' }
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const get = async path => {
    const res = await fetch(`https://api.github.com/repos/${REPO}/${path}`, { headers, signal: AbortSignal.timeout(15_000) })
    if (!res.ok) throw new Error(`GitHub ${path}: HTTP ${res.status}`)
    return res.json()
  }
  const out = {}
  for (const pr of prs) {
    const j = await get(`pulls/${pr}`)
    if (!j.merged_at || !j.merge_commit_sha) { out[pr] = false; continue }
    const cmp = await get(`compare/${j.merge_commit_sha}...${sha}`)
    out[pr] = cmp.status === 'ahead' || cmp.status === 'identical'
  }
  return out
}

/**
 * Pure: PR number -> true when its migration file is in this checkout. A ledger PR's
 * migration lands in the tree only when the PR merges, so a build of any commit can tell
 * which PRs it contains without calling GitHub (Vercel builds have no token for this
 * private repo). `exists(file)` says whether supabase/migrations/<file> is present.
 */
export function mergedByTree(pending, exists) {
  const out = {}
  for (const p of pending) out[p.pr] = Boolean(out[p.pr]) || exists(p.migration)
  return out
}

export function treeResolver(dir = 'supabase/migrations') {
  return async pending => {
    const { existsSync } = await import('node:fs')
    const { join } = await import('node:path')
    return mergedByTree(pending, file => typeof file === 'string' && existsSync(join(dir, file)))
  }
}

/** Up migration file names in this checkout. */
export async function localMigrationFiles(dir = 'supabase/migrations') {
  const { readdirSync, existsSync } = await import('node:fs')
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter(f => /^\d{14}_.+\.sql$/.test(f) && !f.endsWith('.down.sql')).sort()
}

/** Pure: files in the checkout that a project hasn't recorded as applied. */
export function unappliedFiles(files, applied) {
  const have = new Set(applied)
  return files.filter(f => !have.has(f))
}

/** A project's recorded migration names, or null before the ledger exists there. */
async function appliedNames(name, call = rpc) {
  try {
    return await call(name, 'applied_migration_names')
  } catch (e) {
    if (/HTTP 404|PGRST202|applied_migration_names/.test(String(e.message))) return null
    throw e
  }
}

function summary(lines) {
  if (process.env.GITHUB_STEP_SUMMARY) {
    import('node:fs').then(fs => fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n'))
  }
}

/**
 * Each poll reads only live's ledger names and beta's pending list (#596: polling both
 * fingerprints was 64% of the app roles' database time on live). Fingerprints are read once,
 * and only when something is missing, to say how many objects differ.
 */
export async function ready(sha, waitMinutes, resolveMerged = pending => mergedInto([...new Set(pending.map(p => p.pr))], sha), deps = {}) {
  const call = deps.rpc ?? rpc
  const files = deps.localFiles ?? localMigrationFiles
  const wait = deps.sleep ?? (ms => new Promise(r => setTimeout(r, ms)))
  const deadline = Date.now() + waitMinutes * 60_000
  let announced = false
  let prints = null
  for (;;) {
    const [pending, liveNames] = await Promise.all([call('beta', 'schema_pending_changes'), appliedNames('live', call)])
    const merged = await resolveMerged(pending)
    let result = readiness({ pending, merged, liveNames, ...(prints ?? {}) })
    if (!liveNames || (!result.ready && !prints)) {
      const [live, beta] = await Promise.all([call('live', 'schema_fingerprint'), call('beta', 'schema_fingerprint')])
      prints = { live, beta }
      result = readiness({ pending, merged, liveNames, ...prints })
    }
    const { ready: ok0, missing } = result
    if (liveNames) {
      for (const f of unappliedFiles(await files(), liveNames)) {
        if (!missing.some(m => m.migration === f)) missing.push({ pr: '?', migration: f, objects: 'not recorded' })
      }
    }
    const ok = ok0 && missing.length === 0
    if (ok) {
      console.log(`Live schema ready for ${sha.slice(0, 7)}: ${Object.values(merged).filter(Boolean).length} merged migration(s) checked, all on live.`)
      if (announced) summary(['', `**Live now has it.** Passed at ${new Date().toISOString()}; Vercel can promote this deploy.`])
      return
    }
    if (!announced) {
      announced = true
      const rows = missing.map(m => `| #${m.pr} | \`${m.migration}\` | ${m.objects} |`)
      summary([
        '### Live schema not ready',
        '',
        'This commit includes merged PRs whose migration is not on live yet. The production deploy waits (the Vercel build gate, scripts/vercel-schema-gate.mjs) until it is.',
        '',
        '| PR | Migration | Objects that differ |', '|---|---|---|', ...rows,
        '',
        `Apply each to live (Supabase MCP \`apply_migration\` on rmelsdqgrpfjzqisycdl), then \`select beta_meta.complete_pr(<PR>);\` on beta. This check polls every 2 minutes for ${waitMinutes} minutes and passes by itself; after that, re-run the job.`,
      ])
      for (const m of missing) console.log(`::warning title=Live schema not ready::Apply ${m.migration} from #${m.pr} to live (${m.objects} object(s) differ)`)
    }
    if (Date.now() >= deadline) {
      console.error(`Still missing on live after ${waitMinutes} min: ${missing.map(m => `#${m.pr} ${m.migration}`).join(', ')}`)
      process.exitCode = 1
      return
    }
    console.log(`Waiting for live: ${missing.map(m => `#${m.pr}`).join(', ')}; checking again in 2 minutes`)
    await wait(120_000)
  }
}

async function main() {
  const [live, beta, pending] = await Promise.all([rpc('live', 'schema_fingerprint'), rpc('beta', 'schema_fingerprint'), rpc('beta', 'schema_pending_changes')])
  const states = await prStates([...new Set(pending.map(p => p.pr))])
  const { errors, notes } = evaluate({ live, beta, pending, states })
  // Migration files nobody applied (#439).
  const files = await localMigrationFiles()
  const onPr = process.env.GITHUB_EVENT_NAME === 'pull_request'
  for (const [project, needed] of [['beta', true], ['live', !onPr]]) {
    if (!needed) continue
    const names = await appliedNames(project)
    if (!names) { notes.push(`${project} has no migration ledger yet (applied_migration_names): file check skipped`); continue }
    for (const f of unappliedFiles(files, names)) {
      errors.push(project === 'beta'
        ? `${f} is not applied to beta: run it there with beta_meta.apply_pr_migration(<PR>, '${f}', $up$...$up$, $down$...$down$)`
        : `${f} is merged but not applied to live: apply it to live (it records itself), then complete_pr on beta`)
    }
  }
  for (const n of notes) console.log(`note: ${n}`)
  if (!errors.length) {
    console.log(`Schemas match: ${Object.keys(live).length} objects compared (live vs beta)${pending.length ? ', apart from the open PR changes above' : ''}.`)
    return
  }
  console.error(`Schema drift: ${errors.length} problem(s) between live and beta:`)
  for (const e of errors) console.error(`  ${e}`)
  console.error('\nSee docs/agents/ops.md, "Schema migrations".')
  if (process.env.GITHUB_ACTIONS) {
    console.log(`::error title=Schema drift::${errors.length} problem(s) between live and beta: ${errors.slice(0, 5).join(' | ')}`)
  }
  process.exitCode = 1
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2)
  const at = args.indexOf('--ready')
  const wait = Number(args[args.indexOf('--wait') + 1]) || (args.includes('--wait') ? 180 : 0)
  // --ready-local: decide which ledger PRs this checkout contains from its migration files
  // (no GitHub call), for the Vercel production build (scripts/vercel-schema-gate.mjs).
  const run = args.includes('--ready-local')
    ? ready(process.env.VERCEL_GIT_COMMIT_SHA || 'checkout', wait, treeResolver())
    : at >= 0
      ? ready(args[at + 1] || process.env.GITHUB_SHA, wait)
      : main()
  run.catch(e => { console.error(e.message); process.exitCode = 1 })
}
