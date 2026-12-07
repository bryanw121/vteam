#!/usr/bin/env node
/**
 * Applies merged migrations to live, then clears their PRs from beta's ledger (Dec 6 2026).
 *
 * Until now step 3 of "Schema migrations" (CLAUDE.md) was done by hand after each merge, and
 * on Dec 6 #569 merged without it: every PR's drift check failed and the production build
 * waited until someone applied it. .github/workflows/apply-migrations.yml runs this on every
 * push to main that touches supabase/migrations/, in the `production` environment (the same
 * approval and SUPABASE_ACCESS_TOKEN as the edge function deploys).
 *
 * What it does, in order:
 * 1. Lists the up-migration files in the checkout and the names live has recorded
 *    (public.applied_migrations, written by each file's own note_migration()).
 * 2. Runs each file live hasn't recorded, oldest first, through the Supabase Management API
 *    (POST /v1/projects/<ref>/database/query). It stops at the first failure: later files may
 *    depend on it, and the deploy gate keeps the site on the old build meanwhile.
 * 3. Checks that each file recorded itself on live (a file without note_migration() fails).
 * 4. Runs beta_meta.complete_pr(<n>) on beta for every PR in beta's ledger whose migrations are
 *    all in this checkout and recorded on live.
 * Then the drift check, the Live schema ready check and the Vercel gate all pass on their own.
 *
 * --dry-run prints the plan without changing anything.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { localMigrationFiles, unappliedFiles } from './schema-drift.mjs'

export const REFS = { live: 'rmelsdqgrpfjzqisycdl', beta: 'uifolvbwtrbcmfrvelnl' }
const DIR = 'supabase/migrations'

/**
 * Pure: what to run on live and which beta ledger PRs are then done.
 * `pending` is beta's ledger (schema_pending_changes(): rows with pr and migration).
 */
export function migrationPlan({ files, liveApplied, pending = [] }) {
  const toApply = unappliedFiles(files, liveApplied)
  const onLive = new Set([...liveApplied, ...toApply])
  const inTree = new Set(files)
  const byPr = new Map()
  for (const p of pending) {
    if (p?.pr == null) continue
    const list = byPr.get(p.pr) ?? []
    if (typeof p.migration === 'string') list.push(p.migration)
    byPr.set(p.pr, list)
  }
  const toComplete = [...byPr.entries()]
    .filter(([, migs]) => migs.length > 0 && migs.every(m => inTree.has(m) && onLive.has(m)))
    .map(([pr]) => pr)
    .sort((a, b) => Number(a) - Number(b))
  return { toApply, toComplete }
}

export async function query(ref, sql, token) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query: sql }),
    signal: AbortSignal.timeout(120_000),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${ref}: HTTP ${res.status}: ${text.slice(0, 800)}`)
  return text ? JSON.parse(text) : []
}

function summary(line) {
  console.log(line)
  if (process.env.GITHUB_STEP_SUMMARY) {
    import('node:fs').then(fs => fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n'))
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const token = process.env.SUPABASE_ACCESS_TOKEN
  if (!token) {
    summary('::warning::No SUPABASE_ACCESS_TOKEN: nothing applied. Apply the new migrations to live by hand.')
    process.exit(1)
  }
  const files = await localMigrationFiles(DIR)
  const liveApplied = (await query(REFS.live, 'select name from public.applied_migrations', token)).map(r => r.name)
  let pending = []
  let betaReachable = true
  try {
    pending = await query(REFS.beta, 'select public.schema_pending_changes() as p', token)
    pending = pending[0]?.p ?? []
  } catch (e) {
    betaReachable = false
    summary(`::warning::Couldn't read beta's ledger (${String(e.message).slice(0, 200)}). Live is still updated; clear beta by hand with beta_meta.complete_pr(<PR>).`)
  }
  const { toApply, toComplete } = migrationPlan({ files, liveApplied, pending })
  summary(`### Migrations\n- To apply on live: ${toApply.length ? toApply.map(f => `\`${f}\``).join(', ') : 'none'}\n- Beta ledger PRs to complete: ${toComplete.length ? toComplete.map(n => `#${n}`).join(', ') : 'none'}`)
  if (dryRun) return

  for (const file of toApply) {
    const sql = readFileSync(join(DIR, file), 'utf8')
    try {
      await query(REFS.live, sql, token)
    } catch (e) {
      summary(`::error::${file} failed on live: ${e.message}`)
      process.exit(1)
    }
    const recorded = await query(REFS.live, `select 1 from public.applied_migrations where name = '${file.replace(/'/g, "''")}'`, token)
    if (!recorded.length) {
      summary(`::error::${file} ran on live but didn't record itself: it must end with select public.note_migration('${file}');`)
      process.exit(1)
    }
    summary(`- Applied \`${file}\` on live`)
  }

  if (!betaReachable) return
  for (const pr of toComplete) {
    try {
      await query(REFS.beta, `select beta_meta.complete_pr(${Number(pr)})`, token)
      summary(`- Cleared #${pr} from beta's ledger`)
    } catch (e) {
      summary(`::warning::complete_pr(${pr}) on beta failed: ${String(e.message).slice(0, 300)}`)
    }
  }
  if (toApply.length) summary('Regenerate `types/database.ts` from live in the next PR that touches these tables.')
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(e => { console.error(e); process.exit(1) })
}
