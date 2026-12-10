#!/usr/bin/env node
/**
 * Puts a PR's migrations on beta (step 2 of "Schema migrations" in CLAUDE.md), and takes them off
 * again when the PR is closed without merging (step 4). Dec 6 2026: this was by hand, and #564 sat
 * blocked for hours because only the owner could run SQL on beta.
 *
 *   node scripts/beta-migrations.mjs apply --pr <n> --base <ref> [--before <sha>]
 *   node scripts/beta-migrations.mjs rollback --pr <n>
 *
 * apply: the PR's new up-migrations (files added or changed against the base, .down.sql aside)
 * go through beta_meta.apply_pr_migration(pr, file, up, down), oldest first. When a file already
 * on beta changed in this push, or left the PR, the PR's beta changes are rolled back first and
 * everything is applied again, so beta always matches the PR's files.
 * rollback: beta_meta.rollback_pr(pr), when beta's ledger has the PR.
 * Uses the Supabase Management API with SUPABASE_ACCESS_TOKEN (the production environment's); without it, it says so and
 * does nothing (the drift check then names the SQL to run by hand).
 */
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { REFS, query } from './apply-migrations.mjs'

const DIR = 'supabase/migrations'

export const isUpMigration = f => f.startsWith(`${DIR}/`) && f.endsWith('.sql') && !f.endsWith('.down.sql')
export const baseName = f => f.slice(DIR.length + 1)

/**
 * Pure: what to do on beta for this PR.
 * prFiles: the PR's up-migration names; onBeta: names beta's ledger has for this PR;
 * changedNow: names changed in this push (null when unknown, e.g. the first run).
 */
export function betaPlan({ prFiles, onBeta, changedNow }) {
  const files = [...prFiles].sort()
  const have = new Set(onBeta)
  const stale = files.filter(f => have.has(f) && changedNow?.includes(f))
  const gone = [...have].filter(f => !files.includes(f))
  if (stale.length || gone.length) return { rollback: true, apply: files, why: [...stale.map(f => `${f} changed`), ...gone.map(f => `${f} left the PR`)] }
  return { rollback: false, apply: files.filter(f => !have.has(f)), why: [] }
}

/** Pure: a dollar-quote tag that doesn't occur in any of the texts. */
export function dollarTag(texts, rand = () => randomBytes(4).toString('hex')) {
  for (;;) {
    const tag = `$vteam_${rand()}$`
    if (!texts.some(t => t.includes(tag))) return tag
  }
}

export function applySql(pr, file, up, down) {
  const t = dollarTag([up, down])
  return `select beta_meta.apply_pr_migration(${Number(pr)}, '${file.replace(/'/g, "''")}', ${t}${up}${t}, ${t}${down}${t});`
}

const git = args => execFileSync('git', args, { encoding: 'utf8' }).split('\n').map(s => s.trim()).filter(Boolean)

function say(line) {
  console.log(line)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n')
}

async function ledgerFor(pr, token) {
  const rows = await query(REFS.beta, 'select public.schema_pending_changes() as p', token)
  const all = rows[0]?.p ?? []
  return [...new Set(all.filter(p => String(p.pr) === String(pr)).map(p => p.migration))]
}

async function main() {
  const mode = process.argv[2]
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined }
  const pr = arg('--pr')
  const token = process.env.SUPABASE_ACCESS_TOKEN
  if (!pr) throw new Error('--pr is required')
  if (!token) {
    say(`::notice::No SUPABASE_ACCESS_TOKEN: beta not changed. Apply #${pr}'s migrations to beta by hand (docs/agents/ops.md, Schema migrations).`)
    return
  }
  const onBeta = await ledgerFor(pr, token)
  if (mode === 'rollback') {
    if (!onBeta.length) { say(`#${pr} has nothing on beta.`); return }
    await query(REFS.beta, `select beta_meta.rollback_pr(${Number(pr)});`, token)
    say(`### Beta: rolled back #${pr} (${onBeta.join(', ')})`)
    return
  }
  const base = arg('--base') ?? 'origin/main'
  const prFiles = git(['diff', '--name-only', '--diff-filter=AM', `${base}...HEAD`, '--', `${DIR}/`]).filter(isUpMigration).map(baseName)
  const before = arg('--before')
  let changedNow = null
  if (before && !/^0+$/.test(before)) {
    try { changedNow = git(['diff', '--name-only', `${before}`, 'HEAD', '--', `${DIR}/`]).filter(isUpMigration).map(baseName) } catch { changedNow = null }
  }
  const plan = betaPlan({ prFiles, onBeta, changedNow })
  if (!plan.rollback && plan.apply.length === 0) { say(`### Beta: #${pr}'s migrations are already there${prFiles.length ? ` (${prFiles.join(', ')})` : ' (none)'}`); return }
  if (plan.rollback) {
    await query(REFS.beta, `select beta_meta.rollback_pr(${Number(pr)});`, token)
    say(`### Beta: rolled back #${pr} first (${plan.why.join('; ')})`)
  }
  for (const file of plan.apply) {
    const up = readFileSync(`${DIR}/${file}`, 'utf8')
    let down
    try { down = readFileSync(`${DIR}/${file.replace(/\.sql$/, '.down.sql')}`, 'utf8') } catch {
      say(`::error::${file} has no .down.sql, so it can't go on beta (Migration safety fails on this too).`)
      process.exit(1)
    }
    try {
      await query(REFS.beta, applySql(pr, file, up, down), token)
    } catch (e) {
      say(`::error::${file} failed on beta: ${String(e.message).slice(0, 600)}`)
      process.exit(1)
    }
    say(`- Applied \`${file}\` to beta for #${pr}`)
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(e => { console.error(e); process.exit(1) })
