#!/usr/bin/env node
/**
 * A first visit on a mid-range phone (#331): a guest with nothing saved on the
 * device opens `/` in the mocked web export, on a 4× slower CPU and a 150 ms
 * round trip, with every Supabase response taking `--server` ms (380 by
 * default, live's feed time in November 2026). The download is throttled to
 * what the compressed scripts would take on about 9 Mbps (the export is served
 * uncompressed here).
 *
 * It reports, as the median of `--runs`:
 *   feedReadyMs     the page's own feed request answered (#184)
 *   scriptsMs       the first-load scripts downloaded
 *   appStartMs      the app's first request of its own (it has started)
 *   cardMs          the first event card in the page
 *   paintMs         the splash gone with the card showing
 * and the first-load scripts' raw size (`scriptsKB`).
 *
 * Then the same with a feed the size of the real one (lib/bigFeed.mjs, about 190 games; the fixtures have a
 * dozen, so a feed that draws every card before showing one passed, Dec 21 2026): `realFeedCardMs`, the median
 * wait for the first card, and `realFeedFirstCards`, how many cards it was drawn with. The time has a budget like
 * `cardMs`; the count must stay under a quarter of the feed, which no slow runner can blur.
 *
 * Compared with scripts/shots/first-visit-budget.json: `scriptsKB` over budget
 * fails at once (it's deterministic; the budget has 2% headroom); `cardMs` over budget is measured again
 * and fails if still over. `--update` writes today's numbers where they
 * are lower than the budget; `--raise` writes higher ones too (say why in the PR).
 *
 *   node scripts/shots/first-visit-flow.mjs --dist dist-mock [--runs 5] [--cpu 4] [--server 380] [--update [--raise]] [--out first-visit-report]
 */
import { cardBudgetFor, nextBudget } from './lib/firstVisit.mjs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { bigFeedNow, defaultNow, TIME_ZONE } from './fixtures/time.mjs'
import { installBigFeed, REAL_FEED_GAMES, startClockAt } from './lib/bigFeed.mjs'

const args = parseArgs(process.argv.slice(2))
const dist = resolve(args.dist || 'dist-mock')
const out = resolve(args.out || 'first-visit-report')
const runs = Number(args.runs ?? 5)
const cpu = Number(args.cpu ?? 4)
const serverMs = Number(args.server ?? 380)
const budgetFile = resolve('scripts/shots/first-visit-budget.json')
await mkdir(out, { recursive: true })

/** Raw size of the scripts index.html loads before the app runs. */
async function firstLoadKB() {
  const html = await readFile(join(dist, 'index.html'), 'utf8')
  const scripts = [...html.matchAll(/<script[^>]*src="([^"]+\.js)"/g)].map(m => m[1])
  let bytes = 0
  for (const s of scripts) bytes += (await stat(join(dist, s))).size
  return Math.round(bytes / 1024)
}

const median = values => {
  const v = values.filter(x => typeof x === 'number').sort((a, b) => a - b)
  return v.length ? v[Math.floor(v.length / 2)] : null
}

async function measureOnce(browser, server, realFeed = false) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: TIME_ZONE, locale: 'en-US' })
  try {
    const page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
    await cdp.send('Network.enable')
    // ~9 Mbps for brotli-sized scripts ≈ 40 Mbps for the uncompressed files served here.
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 40e6 / 8, uploadThroughput: 1.5e6 / 8 })
    const now = realFeed ? bigFeedNow() : defaultNow()
    if (realFeed) await startClockAt(page, now)
    await installSupabaseMock(page, { now, signedIn: false, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
    if (realFeed) await installBigFeed(page, now)
    const requests = []
    const t0 = Date.now()
    await page.route(u => u.href.includes('.supabase.co/'), async route => {
      if (route.request().method() !== 'OPTIONS') {
        const started = Date.now() - t0
        await new Promise(r => setTimeout(r, serverMs))
        requests.push({ path: new URL(route.request().url()).pathname, started, done: Date.now() - t0 })
      }
      await route.fallback()
    })
    // Splash vs first card, timed in the page: the splash must not leave before the games are there (Dec 4 2026).
    const testId = realFeed ? 'external-session-card' : 'event-card'
    await page.addInitScript(testId => {
      const w = /** @type {any} */ (window)
      w.__vteamFirst = { card: null, splashGone: null, splashSeen: false }
      const check = () => {
        const f = w.__vteamFirst
        const cards = f.card == null ? document.querySelectorAll(`[data-testid="${testId}"]`).length : 0
        if (cards) { f.card = performance.now(); f.cards = cards }
        const beta = Array.from(document.querySelectorAll('div, span')).some(el => el.childElementCount === 0 && el.textContent === 'BETA')
        if (beta) f.splashSeen = true
        else if (f.splashSeen && f.splashGone == null) f.splashGone = performance.now()
        if (f.card == null || f.splashGone == null) requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    }, testId)
    await page.goto(`${server.url}/`, { waitUntil: 'commit' })
    const card = page.getByTestId(testId).filter({ visible: true }).first()
    await card.waitFor({ timeout: 60_000 })
    const cardMs = Date.now() - t0
    // The app tree mounts under the splash: "BETA" leaving is when the card can be seen.
    await page.getByText('BETA', { exact: true }).waitFor({ state: 'detached', timeout: 60_000 }).catch(() => {})
    const paintMs = Date.now() - t0
    const scriptsMs = await page.evaluate(() => Math.round(Math.max(0, ...performance.getEntriesByType('resource')
      .filter(e => e.name.endsWith('.js')).map(e => e.responseEnd))))
    const feed = requests.find(r => r.path.endsWith('/rpc/get_feed_span'))
    const appFirst = requests.find(r => !r.path.endsWith('/rpc/get_feed_span'))
    const first = await page.evaluate(() => /** @type {any} */ (window).__vteamFirst)
    const cardBeforeSplashGone = first.card != null && first.splashGone != null && first.card <= first.splashGone
    return { feedReadyMs: feed?.done ?? null, scriptsMs, appStartMs: appFirst?.started ?? null, cardMs, paintMs, cardBeforeSplashGone, firstCards: first.cards }
  } finally {
    await context.close()
  }
}

/**
 * How fast this runner is (#605's PRs, Dec 7 2026: the same app drew its first card in 2.4 s on one
 * CI runner and 3.3 s on another, and three PRs that changed no app code failed). A fixed piece of
 * work (JSON, sorting, string building, much like starting the app) at the same CPU throttle,
 * median of 5. The card budget scales with it, never below the budget written down.
 */
async function calibrate(browser) {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
    await page.setContent('<!doctype html><title>calibrate</title>')
    const times = []
    for (let i = 0; i < 5; i++) {
      times.push(await page.evaluate(() => {
        const t = performance.now()
        const rows = Array.from({ length: 4000 }, (_, i) => ({ id: `row-${i}`, title: `Game ${i % 97}`, at: (i * 7919) % 100000, tags: [i % 3, i % 5] }))
        let out = 0
        for (let k = 0; k < 30; k++) {
          const copy = JSON.parse(JSON.stringify(rows))
          copy.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
          out += copy.map(r => `${r.title}·${r.tags.join(',')}`).join('|').length
        }
        if (!out) throw new Error('unreachable')
        return Math.round(performance.now() - t)
      }))
    }
    return median(times)
  } finally {
    await context.close()
  }
}

/** The first card's wait and how many cards came with it, on a feed the size of the real one. */
async function measureRealFeed(browser, server, n) {
  const samples = []
  for (let i = 0; i < n; i++) samples.push(await measureOnce(browser, server, true))
  return { realFeedCardMs: median(samples.map(s => s.cardMs)), realFeedPaintMs: median(samples.map(s => s.paintMs)), realFeedFirstCards: Math.max(...samples.map(s => s.firstCards ?? 0)) }
}

async function measure(browser, server, n) {
  const samples = []
  for (let i = 0; i < n; i++) samples.push(await measureOnce(browser, server))
  const keys = ['feedReadyMs', 'scriptsMs', 'appStartMs', 'cardMs', 'paintMs']
  return { ...Object.fromEntries(keys.map(k => [k, median(samples.map(s => s[k]))])), cardBeforeSplashGone: samples.every(s => s.cardBeforeSplashGone), samples }
}

const server = await serveDist(dist)
const browser = await launchChromium()
let measured
const failures = []
try {
  const calibrationMs = await calibrate(browser)
  measured = { scriptsKB: await firstLoadKB(), calibrationMs, ...(await measure(browser, server, runs)), ...(await measureRealFeed(browser, server, runs)) }
  let budget = {}
  try { budget = JSON.parse(await readFile(budgetFile, 'utf8')) } catch { /* first run */ }
  const cardBudget = cardBudgetFor(budget, calibrationMs)
  measured.cardBudgetMs = cardBudget
  if (!args.update) {
    if (budget.scriptsKB && measured.scriptsKB > budget.scriptsKB) {
      failures.push(`First-load scripts are ${measured.scriptsKB} KB raw, over the budget of ${budget.scriptsKB} KB. Run node scripts/entry-deps.mjs --dist <export> --report to see what grew.`)
    }
    if (!measured.cardBeforeSplashGone) {
      failures.push('The splash left before the first event card was on the page. On a first visit to Events the splash waits for the feed (splashMayEnd in utils/splash.ts, lib/firstScreen.ts).')
    }
    if (cardBudget && measured.cardMs > cardBudget) {
      const again = await measure(browser, server, runs)
      const scaled = cardBudget > budget.cardMs ? ` (${budget.cardMs} ms, scaled for this runner: calibration ${calibrationMs} ms against ${budget.calibrationMs} ms)` : ''
      if (again.cardMs > cardBudget) failures.push(`The first event card showed at ${again.cardMs} ms (and ${measured.cardMs} ms before that), over the budget of ${cardBudget} ms${scaled}.`)
      else measured = { ...measured, ...again, retried: true }
    }
    const realBudget = cardBudgetFor({ ...budget, cardMs: budget.realFeedCardMs }, calibrationMs)
    if (measured.realFeedFirstCards > REAL_FEED_GAMES / 4) {
      failures.push(`With ${REAL_FEED_GAMES} games the first card came with ${measured.realFeedFirstCards} others: the feed draws what fills the window first, then the rest (utils/firstCards.ts, hooks/feed/useDrawRest.ts).`)
    }
    if (realBudget && measured.realFeedCardMs > realBudget) {
      const again = await measureRealFeed(browser, server, runs)
      if (again.realFeedCardMs > realBudget) failures.push(`With ${REAL_FEED_GAMES} games the first card showed at ${again.realFeedCardMs} ms (and ${measured.realFeedCardMs} ms before that), over the budget of ${realBudget} ms.`)
      else measured = { ...measured, ...again, retried: true }
    }
  }
} finally {
  await browser.close()
  server.close?.()
}

const row = k => `| ${k} | ${measured[k] ?? '–'} |`
const summary = [
  '## First visit (guest, mid-range phone)',
  '',
  `${cpu}× CPU, 150 ms round trip, server ${serverMs} ms, median of ${runs}.`,
  '',
  '| | |',
  '| --- | --- |',
  row('calibrationMs'), row('cardBudgetMs'), row('scriptsKB'), row('feedReadyMs'), row('scriptsMs'), row('appStartMs'), row('cardMs'), row('paintMs'),
  row('realFeedCardMs'), row('realFeedPaintMs'), row('realFeedFirstCards'),
  '',
  failures.length ? `**Failed:**\n${failures.map(f => `- ${f}`).join('\n')}` : '**Passed.**',
].join('\n')
console.log(summary)
await writeFile(join(out, 'first-visit.json'), JSON.stringify(measured, null, 2))
await writeFile(join(out, 'summary.md'), `${summary}\n`)
if (process.env.GITHUB_STEP_SUMMARY) await writeFile(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`, { flag: 'a' })

if (args.update) {
  // Headroom: 2% on size, so ordinary feature work passes and a library slipping into the
  // first load doesn't; a quarter on the card time, since CI runners vary more than the size.
  // calibrationMs: how fast the runner that wrote it was (calibrate), so a slower one gets more time.
  let old = {}
  try { old = JSON.parse(await readFile(budgetFile, 'utf8')) } catch { /* first run */ }
  await writeFile(budgetFile, `${JSON.stringify(nextBudget(old, measured, !!args.raise), null, 2)}\n`)
  console.log(`Wrote ${budgetFile}`)
}
process.exit(failures.length ? 1 : 0)
