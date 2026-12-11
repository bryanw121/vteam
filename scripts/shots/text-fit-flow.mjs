#!/usr/bin/env node
/**
 * Text size check (#605): opens SCREENS of the mocked export at every text size in
 * TEXT_SIZE_OPTIONS (constants/textSize.ts, so a new size is checked automatically), on a
 * 320-px phone, a 390-px phone and desktop, and counts text cut off with "…", text that runs
 * out of its box or card, and pages that scroll sideways (lib/textFit.mjs). Counts above
 * scripts/shots/text-fit-baseline.json (screen → "<viewport>@<size>" → rule → count) fail; the
 * baseline only shrinks (`npm run text:baseline` after a fix; --strict in CI fails until a
 * smaller count is committed).
 *
 *   node scripts/shots/text-fit-flow.mjs --dist dist-mock [--out text-fit] [--screens a,b]
 *        [--changed <git ref>] [--sizes default,xlarge] [--update-baseline] [--strict]
 *

 * --changed <ref>: only the screens the files that differ between <ref> and HEAD can affect (affected.mjs),
 * which is what PRs run; the nightly run checks every screen.
 */
import { mkdir, readFile, writeFile, appendFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { parseArgs, reportReadyFailures, visitScreens } from './capture.mjs'
import { affectedScreens } from './affected.mjs'
import { baselineFrom, diffBaseline } from './lib/uiConsistency.mjs'
import { textFitNow } from './fixtures/time.mjs'
import { MEASURE_TEXT_FIT, TEXT_FIT_VIEWPORTS, judgeTextFit, renderTextFitMarkdown, textSizesFrom, variantKey } from './lib/textFit.mjs'

const TEXT_SIZE_KEY = 'vteam.textSize'
const args = parseArgs(process.argv.slice(2))
const dist = args.dist || 'dist-mock'
const out = resolve(args.out || 'text-fit')
const BASELINE = resolve('scripts/shots/text-fit-baseline.json')
await mkdir(out, { recursive: true })

const allSizes = textSizesFrom(await readFile(resolve('constants/textSize.ts'), 'utf8'))
const sizes = args.sizes ? String(args.sizes).split(',') : allSizes
let screens = args.screens ? String(args.screens).split(',') : undefined
if (args.changed) {
  const files = execFileSync('git', ['diff', '--name-only', String(args.changed), 'HEAD'], { encoding: 'utf8' }).split('\n').filter(Boolean)
  screens = affectedScreens(files)
  console.log(`Screens the change can affect (${screens.length}): ${screens.join(', ') || 'none'}`)
  if (!screens.length) {
    const md = '## ✅ Text size: no screen this change can affect\n'
    await writeFile(join(out, 'summary.md'), md)
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md)
    process.exit(0)
  }
}
const partial = !!screens || !!args.sizes

/**
 * One visit per screen and width: the page opens at the first size, then each other size is
 * applied in place through the same storage event another tab sends (contexts/textScale.tsx),
 * which is 4× fewer page loads than opening every screen at every size. A switch that changes
 * no text is an error, so a broken switch can't pass as "nothing spills".
 */
async function measure(names) {
  const { results } = await visitScreens(
    { dist, now: textFitNow(), screens: names, sizes: TEXT_FIT_VIEWPORTS, concurrency: Number(args.concurrency ?? 4), label: 'text', localStorage: { [TEXT_SIZE_KEY]: sizes[0] } },
    async (page, r) => {
      const bySize = {}
      for (const [i, size] of sizes.entries()) {
        if (i > 0) {
          await page.evaluate(([key, value]) => {
            try { localStorage.setItem(key, value) } catch {}
            window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }))
          }, [TEXT_SIZE_KEY, size])
          // Two frames for React to draw, then a moment for layout that follows text (wrapping rows).
          await page.evaluate(() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res))))
          await page.waitForTimeout(400)
        }
        bySize[size] = await page.evaluate(MEASURE_TEXT_FIT)
        if (i > 0 && bySize[size].fontSum === bySize[sizes[0]].fontSum && bySize[size].fontSum > 0) {
          r.errors.push(`switching to ${size} text changed no text size`)
        }
      }
      return bySize
    },
  )
  return results.flatMap(r => sizes.map(size => ({ ...r, textSize: size, output: r.output?.[size] ?? null })))
}

const visits = await measure(screens)
const notReady = reportReadyFailures(visits, 'text')
// A size switch that changed nothing means this run didn't check that size at all.
const switchFailures = [...new Set(visits.flatMap(v => v.errors.filter(e => e.includes('changed no text size')).map(e => `${v.screen} (${v.size}): ${e}`)))]
for (const f of switchFailures) console.log(`  SWITCH ${f}`)
const skipped = []
const results = []
for (const v of visits) {
  const viewport = variantKey(v.size, v.textSize)
  if (!v.output) { skipped.push(`${v.screen} (${viewport})`); continue }
  results.push({ screen: v.screen, viewport, ...judgeTextFit(v.output) })
}

if (args['update-baseline']) {
  const previous = existsSync(BASELINE) ? JSON.parse(await readFile(BASELINE, 'utf8')) : {}
  // A partial run only replaces what it measured.
  const next = partial ? structuredClone(previous) : {}
  delete next._notes
  if (partial) for (const r of results) if (next[r.screen]) delete next[r.screen][r.viewport]
  for (const [screen, byVariant] of Object.entries(baselineFrom(results))) Object.assign((next[screen] ??= {}), byVariant)
  for (const name of Object.keys(next)) if (!Object.keys(next[name]).length) delete next[name]
  for (const s of skipped) { const name = s.split(' ')[0]; if (previous[name] && !next[name]) next[name] = previous[name] }
  const notes = previous._notes ?? { about: 'Accepted text size findings (#605): screen → "<viewport>@<text size>" → rule → count. Shrink-only: run `npm run text:baseline` after a fix; never raise a count to get a PR through.' }
  await writeFile(BASELINE, JSON.stringify({ _notes: notes, ...Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b))) }, null, 2) + '\n')
  console.log(`Baseline written: ${Object.keys(next).length} screens with findings.`)
  process.exit(notReady || switchFailures.length ? 1 : 0)
}

const baseline = existsSync(BASELINE) ? JSON.parse(await readFile(BASELINE, 'utf8')) : {}
const strict = !!args.strict
let diff = diffBaseline(results, baseline, { strict })
// A screen caught mid-draw can count one more or one less: measure what differs once more and
// keep the count nearer the baseline before calling it new or fixed.
if (diff.failures.length || diff.improved.length) {
  const again = [...new Set([...diff.failures, ...diff.improved].map(f => f.screen))]
  console.log(`Measuring again: ${again.join(', ')}`)
  for (const v of await measure(again)) {
    if (!v.output) continue
    const r = results.find(x => x.screen === v.screen && x.viewport === variantKey(v.size, v.textSize))
    if (!r) continue
    const base = baseline[r.screen]?.[r.viewport] ?? {}
    const second = judgeTextFit(v.output)
    for (const rule of new Set([...Object.keys(r.counts), ...Object.keys(second.counts)])) {
      const a = r.counts[rule] ?? 0, b = second.counts[rule] ?? 0, want = base[rule] ?? 0
      const nearer = Math.abs(a - want) <= Math.abs(b - want) ? a : b
      if (nearer) r.counts[rule] = nearer; else delete r.counts[rule]
    }
  }
  diff = diffBaseline(results, baseline, { strict })
}
await writeFile(join(out, 'results.json'), JSON.stringify(results, null, 1))
if (diff.improved.length && !partial) {
  const next = baselineFrom(results)
  await writeFile(join(out, 'text-fit-baseline.next.json'), JSON.stringify({ _notes: baseline._notes, ...next }, null, 2) + '\n')
}
const md = renderTextFitMarkdown({ results, diff, skipped, sizes })
await writeFile(join(out, 'summary.md'), md)
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md)

console.log(`Text size: ${diff.judged} judged, ${diff.failures.length} new, ${diff.improved.length} fewer than the baseline${skipped.length ? `, ${skipped.length} not loaded` : ''}.`)
for (const f of diff.failures) console.log(`  NEW ${f.rule} ${f.screen} ${f.viewport}: ${f.count} (baseline ${f.base}) ${f.examples.join('; ')}`)
if (diff.slack) console.log('  SLACK: the baseline allows more than this build has; run `npm run text:baseline` and commit it')
process.exit(diff.failures.length || diff.slack || notReady || switchFailures.length ? 1 : 0)
