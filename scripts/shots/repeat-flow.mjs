#!/usr/bin/env node
/**
 * The same build gives the same pictures (#783): capture every screen twice from one export
 * and fail on any pair that differs, or on any read the mock has no fixture for.
 *
 *   node scripts/shots/repeat-flow.mjs --dist dist-mock --out repeat-report [--desktop] [--screens a,b] [--now ISO]
 *
 * `shots:compare` is the gate refactor PRs pass with "0 changed screens"; it only means
 * something if a screen never differs from itself. On Dec 24 2026 `event-people-balanced`
 * drew different teams on two captures of one export (Balance broke ties with an unseeded
 * Math.random), and 12 of 30 compare pictures read tables the mock didn't have. Runs nightly
 * in stability-nightly.yml. Writes <out>/<screen>-compare.png for each differing pair and
 * <out>/summary.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { capture, parseArgs, reportReadyFailures, reportUnmocked } from './capture.mjs'
import { DEFAULT_TOLERANCE, diffAndRender } from './compare.mjs'
import { SCREENS } from './screens.mjs'
import { defaultNow } from './fixtures/time.mjs'

/**
 * Pixels two captures may differ by and still be the same picture: Chromium's software
 * rasterizer now and then lands one antialiased pixel past the per-channel tolerance (seen on
 * event-guest desktop, 1 pixel, Dec 24 2026). A real change moves hundreds.
 */
export const NOISE_PIXELS = 16

/** Pairs of the two runs' pictures, by screen and size. */
export function pairRuns(first, second, out) {
  return second.filter(b => b.file).flatMap(b => {
    const a = first.find(x => x.screen === b.screen && x.size === b.size && x.file)
    if (!a) return []
    const stem = `${b.screen}${b.size === 'desktop' ? '-desktop' : ''}`
    return [{ screen: b.screen, size: b.size, route: SCREENS[b.screen].route, before: a.file, after: b.file, compare: join(out, `${stem}-compare.png`) }]
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2))
  const out = resolve(typeof args.out === 'string' ? args.out : 'repeat-report')
  mkdirSync(out, { recursive: true })
  const now = typeof args.now === 'string' ? new Date(args.now) : defaultNow()
  const screens = typeof args.screens === 'string' ? args.screens.split(',').map(s => s.trim()).filter(Boolean) : undefined
  const run = suffix => capture({ dist: args.dist ?? 'dist-mock', out, screens, desktop: !!args.desktop, now, suffix })
  const first = await run('-1')
  const second = await run('-2')
  const differing = (await diffAndRender(pairRuns(first, second, out), DEFAULT_TOLERANCE)).filter(d => d.pixels > NOISE_PIXELS)
  for (const d of differing) {
    const line = `${d.screen} (${d.size}) differs between two captures of one build: ${d.pixels} pixels`
    process.stderr.write(`[repeat] FAIL ${line}\n`)
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=repeat: same build, different picture::${line} (something on it is random or timed: seed or freeze it)`)
  }
  const notReady = reportReadyFailures([...first, ...second], 'repeat')
  const unmocked = reportUnmocked(first, 'repeat')
  writeFileSync(join(out, 'summary.json'), JSON.stringify({ pictures: second.length, differing: differing.map(d => ({ screen: d.screen, size: d.size, pixels: d.pixels })) }, null, 2))
  console.log(`Repeat: ${second.length} pictures captured twice, ${differing.length} differ.`)
  if (differing.length || notReady || unmocked) process.exit(1)
}
