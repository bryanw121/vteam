#!/usr/bin/env node
/**
 * Capture named screens of a web export with every Supabase call mocked.
 *
 *   node scripts/shots/capture.mjs --dist dist --out shots [--screens a,b] [--desktop]
 *                                  [--src .] [--now 2026-10-29T15:00:00Z] [--suffix ""] [--scheme dark]
 *
 * Writes <out>/<screen><suffix>.png (390x844 @2x), <screen>-desktop<suffix>.png
 * with --desktop (1280x800), and <out>/capture<suffix>.json describing each shot
 * (ready text found, unknown tables/RPCs hit, page errors).
 *
 * The export must be built against the mock project URL:
 *   EXPO_PUBLIC_SUPABASE_URL=https://shotsmock.supabase.co EXPO_PUBLIC_SUPABASE_ANON_KEY=shots-mock-anon-key npx expo export -p web
 * (compare.mjs does this for you.)
 *
 * --src is the checkout the export was built from: its types/database.ts gives
 * the foreign keys for embeds and its constants/banners.ts + tours.ts the ids to
 * mark as already seen.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { SCREENS } from './screens.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { clock, defaultNow, TIME_ZONE } from './fixtures/time.mjs'

export const VIEWPORTS = {
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' },
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
}
// The smallest phone the app supports (320 px wide, CLAUDE.md): the text size check (#605) opens it.
VIEWPORTS.small = { ...VIEWPORTS.mobile, viewport: { width: 320, height: 640 } }

export function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) { (args._ ??= []).push(a); continue }
    const key = a.slice(2)
    const next = argv[i + 1]
    if (next === undefined || next.startsWith('--')) args[key] = true
    else { args[key] = next; i++ }
  }
  return args
}

/**
 * Chromium for Playwright. Normally the one matching the installed Playwright;
 * when that build isn't on disk (a machine with browsers preinstalled for another
 * Playwright version), the newest headless shell / Chromium under
 * PLAYWRIGHT_BROWSERS_PATH, or SHOTS_CHROMIUM if set.
 */
/** Flags that make rendering repeatable across runs. */
const STABLE_RENDERING = ['--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text', '--hide-scrollbars']

export async function launchChromium() {
  const args = STABLE_RENDERING
  if (process.env.SHOTS_CHROMIUM) return chromium.launch({ executablePath: process.env.SHOTS_CHROMIUM, args })
  if (existsSync(chromium.executablePath())) return chromium.launch({ args })
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(process.env.HOME ?? '', '.cache', 'ms-playwright')
  const found = existsSync(root) ? readdirSync(root)
    .filter(d => /^chromium(_headless_shell)?-\d+$/.test(d))
    .sort((a, b) => Number(b.split('-').pop()) - Number(a.split('-').pop()) || (a.includes('headless') ? -1 : 1))
    .flatMap(d => [
      join(root, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
      join(root, d, 'chrome-linux64', 'chrome'),
      join(root, d, 'chrome-linux', 'chrome'),
    ])
    .find(existsSync) : undefined
  if (!found) return chromium.launch({ args }) // let Playwright explain what is missing
  return chromium.launch({ executablePath: found, args })
}

/** Shortest time from load to shot. */
const MIN_SETTLE_MS = 3000

/**
 * The same build gives the same pictures (#783): `Math.random` in the page is a seeded
 * generator (mulberry32), seeded from the screen's name so screens don't share a sequence.
 * `event-people-balanced` taps Balance, which breaks ties with `Math.random`; unseeded, two
 * captures of one export drew different teams. How many draws the app makes before a tap
 * depends on timing (ids, retries), so the generator is reseeded before every action too
 * (`window.__shotsReseed`). The app's own randomness is untouched outside this harness.
 */
export function screenSeed(name) {
  let h = 2166136261
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619)
  return h >>> 0
}

/**
 * Runs in the page after an action: puts back sideways scroll on boxes nobody can scroll sideways
 * (overflow-x hidden, clip or visible). A click scrolls its target into view, and on some runs that
 * moved the desktop game page's content 140 px left (#783: event-people-balanced desktop). Boxes
 * that do scroll sideways (day strips, carousels) keep their offset.
 */
export function unscrollSideways() {
  for (const el of document.querySelectorAll('*')) {
    if (el.scrollLeft && !/auto|scroll/.test(getComputedStyle(el).overflowX)) el.scrollLeft = 0
  }
}

/** Runs in the page (addInitScript): replaces Math.random with mulberry32(seed), reseedable. */
export function seedRandom(seed) {
  let a = seed >>> 0
  globalThis.__shotsReseed = next => { a = next >>> 0 }
  Math.random = () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

async function settle(page, pending, quietMs = 400, timeoutMs = 8000) {
  const start = Date.now()
  let quietSince = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (pending.size > 0) quietSince = Date.now()
    else if (Date.now() - quietSince >= quietMs) break
    await page.waitForTimeout(50)
  }
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].filter(i => !i.complete).map(i => new Promise(r => { i.onload = i.onerror = r })))
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
  }).catch(() => {})
}

async function runAction(page, action, now) {
  // A day relative to the fixture "now" (the day sheet's cells are named by date): { tapDay: { prefix, days } }.
  if (action.tapDay) {
    const day = new Date(new Date(now).getTime() + action.tapDay.days * 864e5).toLocaleDateString('en-CA', { timeZone: TIME_ZONE })
    await page.getByTestId(`${action.tapDay.prefix}${day}`).first().click({ timeout: 10000 })
  }
  else if (action.tap) {
    const byId = page.getByTestId(action.tap).first()
    // `phone`: a control only the narrow layout draws (the tournament form's Next; wide shows both steps).
    if (action.phone && page.viewportSize().width >= 1080) return
    // `text` is the fallback for older refs that didn't have the testID yet.
    if (action.text && !(await byId.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false))) {
      await page.getByText(action.text, { exact: true }).first().click({ timeout: 5000 })
    } else await byId.click({ timeout: 10000 })
  }
  else if (action.click) await page.getByText(action.click, { exact: false }).first().click({ timeout: 10000 })
  // Right click (desktop) / long press stand-in: opens a chat message's menu.
  else if (action.contextClick) await page.getByText(action.contextClick, { exact: false }).first().click({ button: 'right', timeout: 10000 })
  else if (action.scroll) {
    const vp = page.viewportSize()
    await page.mouse.move(vp.width / 2, vp.height / 2)
    await page.mouse.wheel(0, action.scroll)
  } else if (action.wait) await page.waitForTimeout(action.wait)
}

/** A visit takes about 4 s; a broken one, with every wait below running out, well under this. */
export const VISIT_LIMIT_MS = 120_000
/** Where a `stillClock` screen's clock stops: after any visit can have reached (#783). */
const STILL_CLOCK_MS = VISIT_LIMIT_MS + 30_000

/** `promise`, or `undefined` after `ms`: for closing a page that may itself be stuck. */
const atMost = (promise, ms) => {
  let timer
  return Promise.race([Promise.resolve(promise).catch(() => {}), new Promise(r => { timer = setTimeout(r, ms) })]).finally(() => clearTimeout(timer))
}

/**
 * `visitOnce` with a time limit. Code run inside a page (`page.evaluate`: the fonts and pictures
 * wait, an axe scan) has none of its own, so on Dec 19 2026 one page that never answered held the
 * axe job until its 25 minutes ran out, without saying which page (#751). Now a stuck visit is
 * dropped, named with the step it was on, and opened once more in a fresh context; stuck twice is
 * an error in `result.errors` and marks `result.stuck`, which fails the checks (`readyFailures`).
 */
export async function visitScreen(browser, baseUrl, name, screen, size, opts, onReady) {
  const limit = opts?.visitLimitMs ?? VISIT_LIMIT_MS
  for (let attempt = 1; ; attempt++) {
    const visit = { step: 'opening the page', context: null }
    let timer
    const late = new Promise(r => { timer = setTimeout(() => r(null), limit) })
    const result = await Promise.race([visitOnce(browser, baseUrl, name, screen, size, opts, onReady, visit), late])
    clearTimeout(timer)
    if (result) return result
    const message = `${name} (${size}) was stuck for ${Math.round(limit / 1000)} s while ${visit.step}`
    process.stderr.write(`[visit] ${message}${attempt === 1 ? ', opening it once more' : ''}\n`)
    if (process.env.GITHUB_ACTIONS) console.log(`::warning title=page stuck::${message}`)
    if (visit.context) await atMost(visit.context.close(), 5000)
    if (attempt === 2) return { screen: name, size, file: null, ready: null, stuck: visit.step, misses: [], errors: [`stuck twice, the second time while ${visit.step}`] }
  }
}

/**
 * Open one screen in a fresh context, wait until it has settled, then call
 * `onReady(page, result)` (the screenshot, or an axe scan) and record what it returns in `result.output`.
 * Errors from loading or from `onReady` land in `result.errors`; they never throw.
 */
async function visitOnce(browser, baseUrl, name, screen, size, opts, onReady, visit = {}) {
  const result = { screen: name, size, file: null, ready: null, misses: [], errors: [] }
  // A screen with `geolocation` (#709) runs with location allowed at that fixed spot.
  const located = screen.geolocation ? { geolocation: screen.geolocation, permissions: ['geolocation'] } : {}
  const context = await browser.newContext({ ...VIEWPORTS[size], ...located, locale: 'en-US', timezoneId: TIME_ZONE, reducedMotion: 'reduce', colorScheme: opts?.scheme === 'dark' ? 'dark' : 'light', serviceWorkers: 'block' })
  visit.context = context
  try {
    // Start the page clock at the fixture "now" and let it run (a frozen clock would stall Animated timings).
    // A screen with `clockAt` (#800) opens later than the fixtures' now (an hour before a game), with the same data.
    await context.clock.install({ time: screen.clockAt ? screen.clockAt(clock(new Date(opts.now))) : opts.now })
    await context.addInitScript(seedRandom, screenSeed(name))
    const page = await context.newPage()
    const pending = new Set()
    page.on('request', r => pending.add(r))
    page.on('requestfinished', r => pending.delete(r))
    page.on('requestfailed', r => pending.delete(r))
    page.on('pageerror', e => result.errors.push(e.message.split('\n')[0].slice(0, 300)))
    const signedIn = screen.signedIn !== false
    const { misses } = await installSupabaseMock(page, { now: opts.now, signedIn, seenIds: opts.seenIds, relationships: opts.relationships })
    // Per-tab state a screen needs before it loads (e.g. a guest's saved join, #229). A function gets `opts` (for `now`).
    const seed = typeof screen.sessionStorage === 'function' ? screen.sessionStorage(opts) : screen.sessionStorage
    if (seed) await page.addInitScript(entries => { for (const [k, v] of Object.entries(entries)) sessionStorage.setItem(k, v) }, seed)
    // Automated browsers skip the open-time location check unless they opt in (useFeedCity).
    if (screen.geolocation) await page.addInitScript(() => { try { localStorage.setItem('vteam.locateOnOpen', 'on') } catch {} })
    // Device settings for every screen of a run (the text size check, #605, sets vteam.textSize).
    if (opts.localStorage) await page.addInitScript(entries => { for (const [k, v] of Object.entries(entries)) { try { localStorage.setItem(k, v) } catch {} } }, opts.localStorage)
    await page.goto(baseUrl + screen.route, { waitUntil: 'load', timeout: 30000 })
    const loadedAt = Date.now()
    visit.step = 'waiting for its ready state'
    if (screen.readyTestId) {
      result.ready = await page.getByTestId(screen.readyTestId).first().waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false)
    } else if (screen.ready) {
      result.ready = await page.getByText(screen.ready, { exact: false }).first().waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false)
    } else {
      await page.waitForTimeout(1500)
    }
    visit.step = 'waiting for fonts, pictures and reads'
    await settle(page, pending)
    for (const action of screen.actions ?? []) {
      visit.step = `doing ${JSON.stringify(action)}`
      // The tap's own draws start from the same point every run (#783).
      const reseed = (screenSeed(name) + (screen.actions ?? []).indexOf(action) + 1) >>> 0
      try { await page.evaluate(s => globalThis.__shotsReseed?.(s), reseed); await runAction(page, action, opts.now); await page.evaluate(unscrollSideways); await settle(page, pending) } catch (e) { result.errors.push(`action ${JSON.stringify(action)}: ${e.message.split('\n')[0]}`) }
    }
    // The app defers some reads after startup (chat unread badge at 1.5s, neighbour-tab prefetch at 2s):
    // wait past them so they land in every shot, not in some.
    visit.step = 'waiting for late reads'
    const rest = MIN_SETTLE_MS - (Date.now() - loadedAt)
    if (rest > 0) await page.waitForTimeout(rest)
    await settle(page, pending)
    // A screen with a live countdown (`stillClock`, #783): the page's time is pinned to a fixed
    // moment, so the countdown reads the same however long the visit took. Timers keep running
    // (setFixedTime, not pauseAt: a paused clock stalled the axe scan, which waits on timers).
    if (screen.stillClock) {
      await page.clock.setFixedTime(new Date(new Date(opts.now).getTime() + STILL_CLOCK_MS))
      await page.waitForTimeout(1200)
    }
    visit.step = 'being checked (axe, screenshot or measuring)'
    result.output = await onReady(page, result)
    result.misses = [...misses]
  } catch (e) {
    result.errors.push(e.message.split('\n')[0])
  } finally {
    await context.close()
  }
  return result
}

/**
 * Screens that never showed what they wait for (`ready` text or `readyTestId`, #421): every
 * check that judged them looked at some other state (a loading screen, a no-show card instead
 * of the recap), so callers fail on these rather than pass them. Pure.
 * @param {{ screen: string, size: string, ready: boolean | null, stuck?: string }[]} results
 * @returns {string[]} one line per miss: "<screen> (<size>): never showed <what>"
 */
export function readyFailures(results) {
  return results
    .filter(r => r.ready === false || r.stuck)
    .map(r => {
      if (r.stuck) return `${r.screen} (${r.size}): stuck twice while ${r.stuck}`
      const s = SCREENS[r.screen] ?? {}
      const what = s.readyTestId ? `testID "${s.readyTestId}"` : `"${s.ready}"`
      return `${r.screen} (${r.size}): never showed ${what}`
    })
}

/** Print `readyFailures` (and GitHub annotations in CI); returns whether there were any. */
export function reportReadyFailures(results, label) {
  const misses = readyFailures(results)
  for (const m of misses) {
    process.stderr.write(`[${label}] FAIL ${m}\n`)
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=${label}: screen not ready::${m} (fix its ready text in scripts/shots/screens.mjs, or the fixtures)`)
  }
  return misses.length > 0
}

/** Reads a screen made that the mock has no table or RPC for (#783). Tables and RPCs only: a stray asset path isn't a missing fixture. */
export function unmockedReads(results) {
  return results.flatMap(r => (r.misses ?? []).filter(m => /^(table|rpc) /.test(m)).map(m => `${r.screen} (${r.size}): ${m}`))
}

/** Fails a run on an unmocked read: answered [] it pictures an empty screen, so a change there can't show up in a compare. */
export function reportUnmocked(results, label) {
  const found = unmockedReads(results)
  for (const m of found) {
    process.stderr.write(`[${label}] UNMOCKED ${m}\n`)
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=${label}: unmocked read::${m} (add it to scripts/shots/fixtures/index.mjs or the RPCs in lib/supabaseMock.mjs)`)
  }
  return found.length > 0
}

/** The screenshot `onReady`: writes <out>/<screen>[-desktop]<suffix>.png. */
function screenshotTo(opts) {
  return async (page, result) => {
    const file = join(opts.out, `${result.screen}${result.size === 'desktop' ? '-desktop' : ''}${opts.suffix}.png`)
    await page.screenshot({ path: file, fullPage: !!SCREENS[result.screen].fullPage, animations: 'disabled', caret: 'hide' })
    result.file = file
  }
}

/**
 * Serve `dist`, open every (screen, size) job in Chromium and call `onReady` on each
 * once it has settled. Results come back in job order (screens as given, mobile before desktop).
 * @param {{ dist: string, screens?: string[], sizes: string[], src?: string, now?: Date, concurrency?: number, label?: string, scheme?: 'light' | 'dark' }} o
 * @param {(page: import('playwright').Page, result: object) => Promise<any>} onReady
 */
export async function visitScreens(o, onReady) {
  const dist = resolve(o.dist)
  if (!existsSync(join(dist, 'index.html'))) throw new Error(`No web export at ${dist} (index.html missing)`)
  const names = o.screens?.length ? o.screens : Object.keys(SCREENS)
  const unknown = names.filter(n => !SCREENS[n])
  if (unknown.length) throw new Error(`Unknown screen(s): ${unknown.join(', ')}. Known: ${Object.keys(SCREENS).join(', ')}`)
  const src = resolve(o.src ?? process.cwd())
  const opts = { now: o.now ?? defaultNow(), relationships: loadRelationships(src), seenIds: loadSeenIds(src), scheme: o.scheme, localStorage: o.localStorage }
  const server = await serveDist(dist)
  const browser = await launchChromium()
  const jobs = names.flatMap(n => o.sizes.map(size => [n, size]))
  const results = []
  try {
    const concurrency = o.concurrency ?? 4
    let next = 0
    await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
      while (next < jobs.length) {
        const [name, size] = jobs[next++]
        const r = await visitScreen(browser, server.url, name, SCREENS[name], size, opts, onReady)
        results.push(r)
        const flag = r.errors.length ? ' (errors)' : r.ready === false ? ' (ready text not found)' : ''
        process.stderr.write(`  ${o.label ?? 'shot'} ${name}${size === 'desktop' ? ' desktop' : ''}${flag}\n`)
      }
    }))
  } finally {
    await atMost(browser.close(), 15_000)
    await atMost(server.close(), 5000)
  }
  const order = new Map(jobs.map(([n, s], i) => [`${n}|${s}`, i]))
  results.sort((a, b) => order.get(`${a.screen}|${a.size}`) - order.get(`${b.screen}|${b.size}`))
  return { results, now: opts.now }
}

/**
 * Capture `screens` (names) from `dist` into `out`. Returns one result per shot.
 * @param {{ dist: string, out: string, screens?: string[], desktop?: boolean, src?: string, now?: Date, suffix?: string, concurrency?: number }} o
 */
export async function capture(o) {
  const suffix = o.suffix ?? ''
  const now = o.now ?? defaultNow()
  if (!existsSync(join(resolve(o.dist), 'index.html'))) throw new Error(`No web export at ${resolve(o.dist)} (index.html missing)`)
  await mkdir(o.out, { recursive: true })
  const { results } = await visitScreens(
    { dist: o.dist, screens: o.screens, sizes: o.desktop ? ['mobile', 'desktop'] : ['mobile'], src: o.src, now, concurrency: o.concurrency, scheme: o.scheme },
    screenshotTo({ out: o.out, suffix }),
  )
  for (const r of results) delete r.output
  await writeFile(join(o.out, `capture${suffix}.json`), JSON.stringify({ now: now.toISOString(), results }, null, 2))
  return results
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    console.log('node scripts/shots/capture.mjs --dist dist --out shots [--screens a,b] [--desktop] [--src .] [--now ISO] [--suffix s] [--scheme dark]')
    console.log('Screens:', Object.keys(SCREENS).join(', '))
    process.exit(0)
  }
  const results = await capture({
    dist: args.dist ?? 'dist',
    out: args.out ?? 'shots',
    screens: typeof args.screens === 'string' ? args.screens.split(',').map(s => s.trim()).filter(Boolean) : undefined,
    desktop: !!args.desktop,
    src: typeof args.src === 'string' ? args.src : undefined,
    now: typeof args.now === 'string' ? new Date(args.now) : undefined,
    suffix: typeof args.suffix === 'string' ? args.suffix : '',
    // The browser's light/dark setting: the app follows it under Match device (the default).
    scheme: args.scheme === 'dark' ? 'dark' : 'light',
  })
  console.log(JSON.stringify(results.map(r => ({ screen: r.screen, size: r.size, file: r.file, ready: r.ready, misses: r.misses, errors: r.errors })), null, 2))
  const notReady = reportReadyFailures(results, 'shots')
  const unmocked = reportUnmocked(results, 'shots')
  if (notReady || unmocked) process.exit(1)
}
