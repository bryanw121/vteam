#!/usr/bin/env node
/**
 * Waits until beta answers quickly before CI's e2e suite starts (Dec 6 2026).
 *
 * That day about ten PRs ran the suite on beta, a free server: its disk IO budget nearly ran out,
 * sign-ins timed out, and each timeout looked like that PR's bug, so it was rerun, which made it
 * worse. Now each run probes beta first (Auth's health and one small REST read, with the public
 * anon key) and starts only after HEALTHY_IN_A_ROW quick answers in a row. If beta stays slow for
 * --wait minutes, the job fails saying beta is busy, not that the PR is broken.
 *
 * Usage: node scripts/beta-ready.mjs [--wait <minutes>]   (EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY)
 */
import { pathToFileURL } from 'node:url'

export const SLOW_MS = 3000
export const HEALTHY_IN_A_ROW = 3

/** Pure: is one probe (both requests) healthy? */
export function probeHealthy(results) {
  return results.length > 0 && results.every(r => r.status >= 200 && r.status < 300 && r.ms < SLOW_MS)
}

/** Pure: the streak after one more probe, and whether beta is ready. */
export function nextStreak(streak, healthy) {
  const next = healthy ? streak + 1 : 0
  return { streak: next, ready: next >= HEALTHY_IN_A_ROW }
}

async function timed(url, headers) {
  const t = Date.now()
  try {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) })
    await r.arrayBuffer()
    return { url, status: r.status, ms: Date.now() - t }
  } catch (e) {
    return { url, status: 0, ms: Date.now() - t, error: String(e?.message ?? e) }
  }
}

async function main() {
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
  if (!base || !key) throw new Error('EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are required')
  const i = process.argv.indexOf('--wait')
  const waitMs = (i > 0 ? Number(process.argv[i + 1]) : 20) * 60_000
  const headers = { apikey: key, authorization: `Bearer ${key}` }
  const deadline = Date.now() + waitMs
  let streak = 0
  let last = []
  for (;;) {
    last = await Promise.all([
      timed(`${base}/auth/v1/health`, headers),
      timed(`${base}/rest/v1/tags?select=id&limit=1`, headers),
    ])
    const healthy = probeHealthy(last)
    const s = nextStreak(streak, healthy)
    streak = s.streak
    console.log(`${healthy ? 'ok  ' : 'slow'} ${last.map(r => `${new URL(r.url).pathname} ${r.status} ${r.ms}ms`).join(' · ')}`)
    if (s.ready) { console.log('Beta is answering quickly: starting e2e.'); return }
    if (Date.now() > deadline) break
    await new Promise(r => setTimeout(r, 20_000))
  }
  const msg = `Beta is busy (slow or failing answers for ${Math.round(waitMs / 60_000)} min: ${last.map(r => `${new URL(r.url).pathname} ${r.status || 'no answer'} ${r.ms}ms`).join(', ')}). This is the shared test server, not this PR: rerun the failed jobs once beta recovers (it refills its disk budget while idle).`
  console.log(`::error title=Beta busy::${msg}`)
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs')
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Beta busy\n\n${msg}\n`)
  }
  process.exit(1)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(e => { console.error(e); process.exit(1) })
