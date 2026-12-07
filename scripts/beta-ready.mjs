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
 * `--report` (#577, run after a failed e2e shard): probes beta a few times and writes to the job
 * summary whether beta was slow, so a slow beta is never mistaken for the PR's bug (and a quick
 * beta says the failure is worth reading). It never fails the job.
 *
 * Usage: node scripts/beta-ready.mjs [--wait <minutes> | --report]   (EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY)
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

/** Pure (#577): what a failed shard's summary says about beta, from a few probes. */
export function slowVerdict(probes) {
  const all = probes.flat()
  const worst = all.reduce((m, r) => Math.max(m, r.status >= 200 && r.status < 300 ? r.ms : Infinity), 0)
  const slow = probes.filter(p => !probeHealthy(p)).length
  if (!probes.length) return { slow: false, line: 'Beta was not probed.' }
  if (slow * 2 >= probes.length) {
    const ms = Number.isFinite(worst) ? `${worst} ms at worst` : 'some requests failed'
    return { slow: true, line: `**Beta was slow when this shard failed** (${slow} of ${probes.length} probes slow or failing, ${ms}). Likely the shared test server, not this PR: rerun the failed jobs once, later.` }
  }
  return { slow: false, line: `Beta answered quickly when this shard failed (${worst} ms at worst): the failure is probably real.` }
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
  const probe = () => Promise.all([
    timed(`${base}/auth/v1/health`, headers),
    timed(`${base}/rest/v1/tags?select=id&limit=1`, headers),
  ])
  if (process.argv.includes('--report')) {
    const probes = []
    for (let n = 0; n < 3; n++) {
      probes.push(await probe())
      if (n < 2) await new Promise(r => setTimeout(r, 5_000))
    }
    const { slow, line } = slowVerdict(probes)
    console.log(slow ? `::warning title=Beta was slow::${line.replace(/\*/g, '')}` : line)
    if (process.env.GITHUB_STEP_SUMMARY) {
      const { appendFileSync } = await import('node:fs')
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Beta at failure time\n\n${line}\n`)
    }
    return
  }
  const deadline = Date.now() + waitMs
  let streak = 0
  let last = []
  for (;;) {
    last = await probe()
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
