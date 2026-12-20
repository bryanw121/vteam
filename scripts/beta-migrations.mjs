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
 * A schedule-only migration (a `-- schedule-only:` line, and nothing but pg_cron calls) changes no
 * schema object, so the ledger refuses it ("changed no schema objects"; the fingerprint leaves
 * schedules out, because beta runs its timers less often). It runs on beta as is, and its .down.sql
 * runs when the PR closes unmerged (Dec 20 2026, #765).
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

const norm = name => name.replace(/^public\./, '').replace(/"/g, '').toLowerCase()

/** Argument types of a function's parameter list ("p_a uuid, p_b boolean default true" → "uuid,boolean"). */
function argTypes(list) {
  return list.split(',').map(a => a.trim()).filter(Boolean)
    .map(a => a.replace(/\s+default\s+.*$/i, '').replace(/^(in|out|inout|variadic)\s+/i, '').split(/\s+/))
    .map(w => (w.length > 1 ? w.slice(1).join(' ') : w[0]).toLowerCase())
    .join(',')
}

/**
 * Pure: the schema objects a migration's SQL drops, or creates, as keys: `function:name(types)`,
 * `table:name`, `column:table.col`, `cron:job`. Enough to see one PR's .down.sql reaching for
 * another migration's objects (below).
 */
export function droppedObjects(sql) {
  const out = new Set()
  for (const m of sql.matchAll(/drop\s+function\s+(?:if\s+exists\s+)?([\w."]+)\s*\(([^)]*)\)/gi)) out.add(`function:${norm(m[1])}(${argTypes(m[2])})`)
  for (const m of sql.matchAll(/drop\s+table\s+(?:if\s+exists\s+)?([\w."]+)/gi)) out.add(`table:${norm(m[1])}`)
  for (const m of sql.matchAll(/alter\s+table\s+(?:only\s+)?([\w."]+)([^;]*);/gi)) {
    for (const c of m[2].matchAll(/drop\s+column\s+(?:if\s+exists\s+)?([\w"]+)/gi)) out.add(`column:${norm(m[1])}.${norm(c[1])}`)
  }
  for (const m of sql.matchAll(/cron\.unschedule\s*\(\s*'([^']+)'/gi)) out.add(`cron:${m[1]}`)
  for (const m of sql.matchAll(/jobname\s*(?:=|in)\s*\(?\s*'([^']+)'/gi)) if (/unschedule/i.test(sql)) out.add(`cron:${m[1]}`)
  return out
}

export function createdObjects(sql) {
  const out = new Set()
  for (const m of sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+([\w."]+)\s*\(([^)]*)\)/gi)) out.add(`function:${norm(m[1])}(${argTypes(m[2])})`)
  for (const m of sql.matchAll(/create\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?([\w."]+)/gi)) out.add(`table:${norm(m[1])}`)
  for (const m of sql.matchAll(/alter\s+table\s+(?:only\s+)?([\w."]+)([^;]*);/gi)) {
    for (const c of m[2].matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?([\w"]+)/gi)) out.add(`column:${norm(m[1])}.${norm(c[1])}`)
  }
  for (const m of sql.matchAll(/cron\.schedule\s*\(\s*'([^']+)'/gi)) out.add(`cron:${m[1]}`)
  return out
}

/**
 * Pure (Dec 12 2026): what rolling back a PR would take from other migrations. Closing #677, a
 * duplicate of #676 that created the same functions, column and cron job, ran #677's .down.sql on
 * beta and dropped #676's objects there; beta then drifted from live and every PR's checks failed.
 * `prDowns` are the closing PR's .down.sql texts; `others` the up SQL of migrations on main and in
 * other PRs on beta. Returns the objects both name, sorted; any means "don't roll back by script".
 */
export function rollbackConflicts(prDowns, others) {
  const dropped = new Set(prDowns.flatMap(sql => [...droppedObjects(sql)]))
  const created = new Set(others.flatMap(sql => [...createdObjects(sql)]))
  return [...dropped].filter(k => created.has(k)).sort()
}

/** Pure: SQL without `--` comments. */
const stripComments = sql => sql.replace(/--[^\n]*/g, '')
/** Pure: SQL with its '…' literals emptied (a cron job's command is text, not a call here). */
const stripLiterals = sql => sql.replace(/'(?:[^']|'')*'/g, "''")

/**
 * Pure: a migration marked `-- schedule-only:` whose statements only call pg_cron (and note or
 * unnote itself). Anything else marked so is refused: it would skip the ledger.
 */
export function scheduleOnly(sql) {
  if (!/^--\s*schedule-only:/m.test(sql)) return false
  const body = stripLiterals(stripComments(sql))
  if (/\b(create|drop|grant|revoke|insert|update|truncate|comment\s+on)\b|\bdelete\s+from\b|\balter\s+\w/i.test(body)) {
    throw new Error('marked schedule-only, but it changes more than pg_cron schedules')
  }
  const calls = [...body.matchAll(/\b([a-z_]+\.[a-z_]+)\s*\(/gi)].map(m => m[1].toLowerCase())
  const allowed = new Set(['cron.schedule', 'cron.unschedule', 'cron.alter_job', 'public.note_migration', 'public.unnote_migration'])
  const other = calls.filter(c => !allowed.has(c))
  if (other.length) throw new Error(`marked schedule-only, but it calls ${[...new Set(other)].join(', ')}`)
  return true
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

/** The closing PR's .down.sql texts, from the checkout (the PR's head). */
function prDownsFor(files) {
  return files.map(f => {
    try { return readFileSync(`${DIR}/${f.replace(/\.sql$/, '.down.sql')}`, 'utf8') } catch { return '' }
  })
}

/** Up SQL of every migration on main and in the other PRs beta holds (fetched from GitHub's pull refs). */
async function otherUps(pr, own, token) {
  const texts = []
  const show = (ref, file) => { try { return execFileSync('git', ['show', `${ref}:${DIR}/${file}`], { encoding: 'utf8' }) } catch { return '' } }
  try { execFileSync('git', ['fetch', '--quiet', 'origin', 'main']) } catch { /* the checkout's own copy */ }
  for (const f of git(['ls-tree', '--name-only', 'origin/main', `${DIR}/`]).map(baseName).filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql') && !own.includes(f))) {
    texts.push(show('origin/main', f))
  }
  const rows = await query(REFS.beta, 'select public.schema_pending_changes() as p', token)
  for (const p of (rows[0]?.p ?? []).filter(p => String(p.pr) !== String(pr))) {
    const ref = `refs/remotes/pr/${Number(p.pr)}`
    try { execFileSync('git', ['fetch', '--quiet', 'origin', `+refs/pull/${Number(p.pr)}/head:${ref}`]) } catch { continue }
    texts.push(show(ref, p.migration))
  }
  return texts
}

/** The checkout's (the closing PR's) schedule-only migrations that beta recorded, with their .down.sql. */
async function scheduleOnlyOnBeta(token) {
  const rows = await query(REFS.beta, 'select public.applied_migration_names() as n', token)
  const applied = new Set(rows[0]?.n ?? [])
  const out = []
  for (const f of git(['ls-files', `${DIR}/`]).filter(isUpMigration).map(baseName)) {
    if (!applied.has(f)) continue
    let up
    try { up = readFileSync(`${DIR}/${f}`, 'utf8') } catch { continue }
    let only = false
    try { only = scheduleOnly(up) } catch { only = false }
    if (!only) continue
    const onMain = (() => { try { execFileSync('git', ['cat-file', '-e', `origin/main:${DIR}/${f}`], { stdio: 'ignore' }); return true } catch { return false } })()
    if (onMain) continue
    try { out.push({ file: f, down: readFileSync(`${DIR}/${f.replace(/\.sql$/, '.down.sql')}`, 'utf8') }) } catch { /* no down: nothing to run */ }
  }
  return out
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
    const schedules = await scheduleOnlyOnBeta(token)
    for (const { file, down } of schedules) {
      await query(REFS.beta, down, token)
      say(`- Undid schedule-only \`${file}\` on beta for #${pr}`)
    }
    if (!onBeta.length) { if (!schedules.length) say(`#${pr} has nothing on beta.`); return }
    const conflicts = rollbackConflicts(prDownsFor(onBeta), await otherUps(pr, onBeta, token))
    if (conflicts.length) {
      say(`::error::Not rolling back #${pr} on beta: its .down.sql drops what another migration on main or in an open PR also creates (${conflicts.join(', ')}). Undo only #${pr}'s own changes by hand (docs/agents/ops.md).`)
      process.exit(1)
    }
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
    let plain
    try { plain = scheduleOnly(up) } catch (e) {
      say(`::error::${file}: ${e.message}`)
      process.exit(1)
    }
    try {
      await query(REFS.beta, plain ? up : applySql(pr, file, up, down), token)
    } catch (e) {
      say(`::error::${file} failed on beta: ${String(e.message).slice(0, 600)}`)
      process.exit(1)
    }
    say(`- Applied \`${file}\` to beta for #${pr}${plain ? ' (schedule-only: outside the ledger, undone if the PR closes unmerged)' : ''}`)
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(e => { console.error(e); process.exit(1) })
