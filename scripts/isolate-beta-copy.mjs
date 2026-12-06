#!/usr/bin/env node
/**
 * Database logic tests run on a local copy of beta's schema (CI's db-tests job). Beta also carries
 * whatever other open PRs are testing there (beta_meta.pending_changes), so a PR that changed a
 * function and its test on beta turned every other PR red: on Dec 6 2026 #569 changed
 * send_event_reminders on beta, and main and #563 then ran the old reminders.test.sql against the
 * new function. This rolls back, on the local copy only, every open or closed-unmerged PR's change
 * except the one under test, so the copy is main plus this PR. Merged PRs stay (their change is
 * main's). Beta itself is never touched.
 *
 *   node scripts/isolate-beta-copy.mjs --db-url <local> [--pr <number>] [--repo owner/name]
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** Which ledger PRs to roll back: every one that isn't this PR and didn't merge. Pure. */
export function prsToRollBack(pending, currentPr, merged) {
  const current = currentPr ? Number(currentPr) : null
  return [...new Set(pending.map(Number))].filter(pr => pr !== current && !merged.has(pr)).sort((a, b) => a - b)
}

function arg(name) {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : undefined
}

const psql = (db, sql) => execFileSync('psql', [db, '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql], { encoding: 'utf8' }).trim()

async function isMerged(repo, pr, token) {
  const res = await fetch(`https://api.github.com/repos/${repo}/pulls/${pr}`, {
    headers: { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  })
  if (res.status === 404) return false
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for PR #${pr}`)
  return (await res.json()).merged === true
}

async function main() {
  const db = arg('db-url')
  if (!db) throw new Error('--db-url is required')
  const current = arg('pr') || null
  const repo = arg('repo') || process.env.GITHUB_REPOSITORY || 'bryanw121/vteam'
  const hasLedger = psql(db, "select to_regclass('beta_meta.pending_changes') is not null") === 't'
  if (!hasLedger) { console.log('No beta ledger in the copy; nothing to isolate.'); return }
  const pending = psql(db, 'select distinct pr from beta_meta.pending_changes order by 1').split('\n').filter(Boolean).map(Number)
  // The ledger is never empty while a PR is testing on beta; an empty copy usually means its rows
  // weren't loaded, so say how many there are for the log.
  console.log(`Beta's ledger lists ${pending.length} PR(s): ${pending.map(p => `#${p}`).join(', ') || 'none'}.`)
  const merged = new Set()
  for (const pr of pending) if (pr !== Number(current) && await isMerged(repo, pr, process.env.GITHUB_TOKEN)) merged.add(pr)
  const roll = prsToRollBack(pending, current, merged)
  for (const pr of roll.slice().reverse()) psql(db, `select beta_meta.rollback_pr(${pr})`)
  const line = roll.length
    ? `Local copy of beta: rolled back other open PRs' changes (${roll.map(p => `#${p}`).join(', ')}), so tests run on main${current ? ` plus #${current}` : ''}.`
    : 'Local copy of beta: no other PR\'s changes to roll back.'
  console.log(line)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n\n`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error(`::error::${e.message}`); process.exit(1) })
}
