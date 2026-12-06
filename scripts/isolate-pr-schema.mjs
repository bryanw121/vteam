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
 * Usage: node scripts/isolate-pr-schema.mjs --db-url <local postgres url>
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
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
