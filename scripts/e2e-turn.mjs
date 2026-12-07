#!/usr/bin/env node
/**
 * Waits for this e2e shard's turn on beta, oldest job first, without cancelling anyone (Dec 6 2026).
 *
 * Runs share beta's e2e account and seed conversation, so only one PR's copy of a shard may run at
 * a time. A GitHub concurrency group did that, but it keeps one pending job per group: with three
 * PRs waiting, the middle one's shard was cancelled and had to be rerun (19 cancelled runs that
 * day). Now every shard job starts, then waits here while an older job with the same name (same
 * shard, another run) is still in progress, and goes when it's the oldest.
 *
 * Usage: node scripts/e2e-turn.mjs --shard <name> [--wait <minutes>]
 * Needs GITHUB_TOKEN (actions: read), GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT.
 */
import { pathToFileURL } from 'node:url'

export const jobName = shard => `E2E (${shard})`

/** Pure: the in-progress jobs of this shard that started before mine (lower id), oldest first. */
export function jobsAhead(myId, name, jobs) {
  return jobs.filter(j => j.name === name && j.status === 'in_progress' && j.id < myId).sort((a, b) => a.id - b.id)
}

async function gh(path, token) {
  const r = await fetch(`https://api.github.com/${path}`, {
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(30_000),
  })
  if (!r.ok) throw new Error(`GitHub ${r.status} for ${path}`)
  return r.json()
}

async function shardJobs(repo, name, token) {
  const runs = (await gh(`repos/${repo}/actions/workflows/ci.yml/runs?status=in_progress&per_page=50`, token)).workflow_runs ?? []
  const all = []
  for (const run of runs) {
    const jobs = (await gh(`repos/${repo}/actions/runs/${run.id}/jobs?filter=latest&per_page=100`, token)).jobs ?? []
    for (const j of jobs) if (j.name === name) all.push({ id: j.id, name: j.name, status: j.status, run: run.id, pr: run.pull_requests?.[0]?.number })
  }
  return all
}

async function main() {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined }
  const shard = arg('--shard')
  const waitMs = Number(arg('--wait') ?? 45) * 60_000
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: runId, GITHUB_RUN_ATTEMPT: attempt } = process.env
  if (!shard || !token || !repo || !runId) throw new Error('--shard and the GitHub Actions environment are required')
  const name = jobName(shard)
  const mine = ((await gh(`repos/${repo}/actions/runs/${runId}/attempts/${attempt ?? 1}/jobs?per_page=100`, token)).jobs ?? []).find(j => j.name === name)
  if (!mine) { console.log(`::warning::Couldn't find this job (${name}); starting without waiting.`); return }
  const deadline = Date.now() + waitMs
  for (;;) {
    let ahead
    try { ahead = jobsAhead(mine.id, name, await shardJobs(repo, name, token)) } catch (e) {
      console.log(`::warning::Couldn't read the queue (${e.message}); starting.`)
      return
    }
    if (ahead.length === 0) { console.log(`${name}: my turn.`); return }
    console.log(`${name}: ${ahead.length} ahead (${ahead.map(j => j.pr ? `#${j.pr}` : `run ${j.run}`).join(', ')}); waiting.`)
    if (Date.now() > deadline) {
      console.log(`::error title=e2e queue::Waited ${Math.round(waitMs / 60_000)} min for ${name}; ${ahead.length} still ahead. Rerun this job later.`)
      process.exit(1)
    }
    await new Promise(r => setTimeout(r, 30_000))
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(e => { console.error(e); process.exit(1) })
