#!/usr/bin/env node
/**
 * Give the local pgTAP database the schema this checkout expects: beta's, minus the changes other
 * open PRs are testing there.
 *
 * db-tests loads a copy of beta, and beta is shared: an open PR's migration sits there until it
 * merges (CLAUDE.md "Schema migrations"). On Dec 6 2026 #569's two_reminders migration changed
 * send_event_reminders() on beta, and every other PR's reminders.test.sql (the old test) failed
 * against it until #569 merged. Here, every change in beta's ledger whose migration file is not in
 * this checkout (another open PR's) is undone with that PR's own .down.sql, newest first, read from
 * the PR's head on GitHub. Changes whose file is here (this PR's, or merged into the base) stay.
 *
 * A .down.sql puts a function back as it was before that PR, which can also undo a later merged
 * change to the same function (Dec 6 2026: undoing #550 restored get_feed_span from before #560's
 * club colors, and club_colors.test.sql failed on every other PR). So after undoing, each function
 * an undone PR touched is redefined from the newest migration in this checkout that is later than
 * the undone one (`reapplyDefinitions`).
 *
 * Usage: node scripts/isolate-pr-schema.mjs --db-url <local postgres url>
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { callRpc } from './schema-drift.mjs'

const MIGRATIONS = 'supabase/migrations'

/** Pure: the ledger entries to undo (not in this checkout), newest first, each once. */
export function changesToUndo(pending, inCheckout) {
  const seen = new Set()
  const out = []
  for (const p of [...pending].reverse()) {
    const key = `${p.pr}:${p.migration}`
    if (seen.has(key) || inCheckout(p.migration)) continue
    seen.add(key)
    out.push({ pr: p.pr, migration: p.migration })
  }
  return out
}

/** Pure: function names in a ledger entry's fingerprint keys ('function:get_feed_span(date, date)'). */
export function functionNames(keys) {
  return [...new Set((keys ?? []).filter(k => typeof k === 'string' && k.startsWith('function:'))
    .map(k => k.slice('function:'.length).replace(/^public\./, '').split('(')[0]))]
}

/** Pure: the whole `create or replace function <name>(…) … as $tag$ … $tag$ …;` statement, the last one in `sql`. */
export function functionDefinition(sql, name) {
  const re = new RegExp(`create\\s+or\\s+replace\\s+function\\s+(?:public\\.)?"?${name}"?\\s*\\(`, 'gi')
  let start = -1
  for (const m of sql.matchAll(re)) start = m.index
  if (start < 0) return null
  const tag = /\bas\s+(\$[A-Za-z_0-9]*\$)/i.exec(sql.slice(start))
  if (!tag) return null
  const bodyStart = start + tag.index + tag[0].length
  const bodyEnd = sql.indexOf(tag[1], bodyStart)
  if (bodyEnd < 0) return null
  const semi = sql.indexOf(';', bodyEnd + tag[1].length)
  return semi < 0 ? null : sql.slice(start, semi + 1)
}

/**
 * Pure: for each function an undone migration touched, its newest definition in a checkout
 * migration later than that undone migration. `files` is [{ name, sql }] in any order;
 * `undone` is [{ migration, keys }].
 */
export function reapplyDefinitions(files, undone) {
  const since = new Map()
  for (const u of undone) {
    for (const fn of functionNames(u.keys)) {
      const prev = since.get(fn)
      if (!prev || u.migration < prev) since.set(fn, u.migration)
    }
  }
  const sorted = [...files].filter(f => !f.name.endsWith('.down.sql')).sort((a, b) => a.name.localeCompare(b.name))
  const out = []
  for (const [fn, after] of since) {
    for (const f of [...sorted].reverse()) {
      if (f.name <= after) break
      const sql = functionDefinition(f.sql, fn)
      if (sql) { out.push({ fn, file: f.name, sql }); break }
    }
  }
  return out
}

export function downFileName(migration) {
  return migration.replace(/\.down\.sql$/, '.sql').replace(/\.sql$/, '.down.sql')
}

function inCheckout(migration) {
  return existsSync(`${MIGRATIONS}/${migration}`) || existsSync(`${MIGRATIONS}/${migration}.sql`)
}

function downSqlFromPr(pr, migration) {
  execFileSync('git', ['fetch', '--quiet', 'origin', `pull/${pr}/head`], { stdio: 'inherit' })
  const name = downFileName(migration.endsWith('.sql') ? migration : `${migration}.sql`)
  return execFileSync('git', ['show', `FETCH_HEAD:${MIGRATIONS}/${name}`], { encoding: 'utf8' })
}

async function main() {
  const i = process.argv.indexOf('--db-url')
  const dbUrl = i > 0 ? process.argv[i + 1] : process.env.LOCAL_DB_URL
  if (!dbUrl) throw new Error('--db-url is required')
  const pending = await callRpc('beta', 'schema_pending_changes')
  const undo = changesToUndo(Array.isArray(pending) ? pending : [], inCheckout)
  if (undo.length === 0) {
    console.log('No other open PR has changes on beta: nothing to undo.')
    return
  }
  const failed = []
  for (const u of undo) {
    try {
      const sql = downSqlFromPr(u.pr, u.migration)
      execFileSync('psql', [dbUrl, '-v', 'ON_ERROR_STOP=1', '-q', '-c', sql], { stdio: ['ignore', 'ignore', 'inherit'] })
      console.log(`Undid #${u.pr} ${u.migration} (another open PR's change on beta).`)
    } catch (e) {
      failed.push(u)
      console.log(`::warning::Couldn't undo #${u.pr} ${u.migration} locally: ${String(e?.message ?? e).split('\n')[0]}`)
    }
  }
  const keysOf = new Map((Array.isArray(pending) ? pending : []).map(p => [`${p.pr}:${p.migration}`, p.keys]))
  const undoneWithKeys = undo.filter(u => !failed.includes(u)).map(u => ({ ...u, keys: keysOf.get(`${u.pr}:${u.migration}`) }))
  const files = readdirSync(MIGRATIONS).filter(n => n.endsWith('.sql')).map(name => ({ name, sql: readFileSync(`${MIGRATIONS}/${name}`, 'utf8') }))
  for (const r of reapplyDefinitions(files, undoneWithKeys)) {
    try {
      execFileSync('psql', [dbUrl, '-v', 'ON_ERROR_STOP=1', '-q', '-c', r.sql], { stdio: ['ignore', 'ignore', 'inherit'] })
      console.log(`Redefined ${r.fn}() from ${r.file} (a later merged change the undo had reverted).`)
    } catch (e) {
      console.log(`::warning::Couldn't redefine ${r.fn}() from ${r.file}: ${String(e?.message ?? e).split('\n')[0]}`)
    }
  }
  const summary = process.env.GITHUB_STEP_SUMMARY
  if (summary) {
    const lines = undo.map(u => `- #${u.pr} \`${u.migration}\`${failed.includes(u) ? ' (could not undo: tests may see it)' : ''}`)
    execFileSync('bash', ['-c', `cat >> "${summary}"`], {
      input: `### Other PRs' beta changes left out of the pgTAP database\n\n${lines.join('\n')}\n`,
    })
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(e => { console.error(e); process.exit(1) })
}
