#!/usr/bin/env node
// The Events feed at its real size, about 190 games (Dec 21 2026). The web draws the cards that fill the
// window, then the rest once those are painted (utils/firstCards, hooks/feed/useDrawRest). What that must
// never break, on phone and desktop, on the mocked export:
//   1. First draw: fewer cards than the feed has, but never an empty stretch in the window, at several sizes.
//   2. The rest: every game is there soon after, and nothing on screen moves as they arrive.
//   3. A `?day=` link opens on its day; a day picked while the rest is still coming goes to that day.
//   4. Back from another screen returns to the same offset, and no frame shows another one. A reload
//      in the middle of the feed opens at the top with every game.
// `--out <dir>` keeps a screenshot of each failure.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { bigFeedNow, TIME_ZONE } from './fixtures/time.mjs'
import { installBigFeed, sessionDay, startClockAt } from './lib/bigFeed.mjs'

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist-mock'))
const now = bigFeedNow()
const failures = []
const CARD = '[data-testid="external-session-card"]'
/** The first day past the feed's window (FEED_WINDOW_DAYS). */
const windowEnd = sessionDay({ starts_at: now.getTime() + 31 * 86_400_000 })

/** On every frame: how many cards there are, where the first one is, the scroll offset, and the lowest card's bottom. */
const WATCH = card => {
  const w = /** @type {any} */ (window)
  const f = w.__feed = { frames: [], shifts: [] }
  new PerformanceObserver(l => { for (const e of /** @type {any} */ (l.getEntries())) if (!e.hadRecentInput) f.shifts.push({ t: e.startTime, value: e.value }) }).observe({ type: 'layout-shift' })
  const tick = () => {
    const cards = [...document.querySelectorAll(card)].filter(c => c.getClientRects().length)
    if (cards.length) {
      const feed = document.querySelector('[data-testid="events-feed"]')
      const shown = !!feed && getComputedStyle(feed).visibility !== 'hidden'
      f.frames.push({ t: performance.now(), n: cards.length, top: Math.round(cards[0].getBoundingClientRect().top), low: Math.round(Math.max(...cards.map(c => c.getBoundingClientRect().bottom))), shown })
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
/** Two boxes in the feed: the page itself scrolls on a phone, the feed's list on desktop. */
const offsetOf = page => page.evaluate(() => {
  let el = document.querySelector('[data-testid="events-feed"]')
  while (el && !(el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement
  return Math.round(el && el !== document.body && el !== document.documentElement ? el.scrollTop : window.scrollY)
})
const topOf = (page, id) => page.getByTestId(id).first().evaluate(n => Math.round(n.getBoundingClientRect().top))

const browser = await launchChromium()
const only = args.only ? new RegExp(String(args.only)) : null
async function check(label, size, options, run) {
  if (only && !only.test(label)) return
  const first = await attempt(label, size, options, run)
  if (!first) return
  // Once more before failing: a stalled runner can miss a frame.
  console.log(`  ${label}: ${first} (trying again)`)
  const second = await attempt(label, size, options, run)
  if (second) failures.push(second)
}
async function attempt(label, size, { path = '/', signedIn = false, cpu = 1 } = {}, run) {
  const phone = size.width < 768
  const context = await browser.newContext({ viewport: size, ...(phone ? { isMobile: true, hasTouch: true } : {}), timezoneId: TIME_ZONE, locale: 'en-US' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  try {
    await startClockAt(page, now)
    await installSupabaseMock(page, { now, signedIn, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
    const { sessions, served } = await installBigFeed(page, now)
    if (cpu > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu })
    await page.addInitScript(WATCH, CARD)
    await page.goto(`${server.url}${path}`, { waitUntil: 'load' })
    await page.locator(CARD).first().waitFor({ timeout: 60_000 })
    /** Waits until every day the server sent has its section (and on a phone every game: desktop keeps a busy day's rest behind a button); how many cards that is. */
    const allDrawn = async () => {
      const inWindow = () => sessions.filter(s => served.has(s.id) && sessionDay(s) < windowEnd)
      const days = () => new Set(inWindow().map(sessionDay)).size
      const games = () => (phone ? inWindow().length : days())
      const counts = () => page.evaluate(card => [document.querySelectorAll('[data-testid^="feed-day-20"]').length, document.querySelectorAll(card).length], CARD)
      const until = Date.now() + 30_000
      for (;;) {
        const [d, n] = await counts()
        if (d >= days() && n >= games()) return n
        if (Date.now() > until) throw new Error(`${label}: ${d} of ${days()} days and ${n} of ${games()} games drawn`)
        await page.waitForTimeout(50)
      }
    }
    await run({ page, phone, served, allDrawn, frames: () => page.evaluate(() => /** @type {any} */ (window).__feed) })
    assert.equal(errors.length, 0, `${label}: page error: ${errors[0]}`)
    console.log(`  ${label}: ok`)
    return null
  } catch (e) {
    if (out) await page.screenshot({ path: `${out}/${label.replace(/\W+/g, '-')}.png` }).catch(() => {})
    return e instanceof Error ? e.message.split('\n')[0] : String(e)
  } finally {
    await context.close()
  }
}

const PHONE = { width: 390, height: 844 }
const DESKTOP = { width: 1280, height: 860 }
const linked = new Date(now.getTime() + 9 * 86_400_000)
const linkedDay = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(linked)

try {
  // 1-2. First draw, then the rest.
  for (const [size, signedIn] of [[PHONE, false], [PHONE, true], [{ width: 360, height: 640 }, false], [{ width: 760, height: 1180 }, false], [DESKTOP, false], [DESKTOP, true], [{ width: 1920, height: 1400 }, false]]) {
    const label = `${size.width}x${size.height} ${signedIn ? 'signed in' : 'guest'}`
    await check(label, size, { signedIn, cpu: 2 }, async ({ page, allDrawn, frames }) => {
      const total = await allDrawn()
      await page.waitForTimeout(500)
      const { frames: seen, shifts } = await frames()
      const partial = seen.filter(f => f.n < total)
      assert.ok(partial.length > 0 && partial[0].n <= total / 2, `${label}: the first draw had ${seen[0].n} of ${total} games, not just the first ones`)
      const low = Math.min(...partial.map(f => f.low))
      assert.ok(low >= size.height, `${label}: the first cards end at ${low} px, above the window's bottom (${size.height})`)
      const from = partial[partial.length - 1].top
      const moved = seen.slice(partial.length).find(f => Math.abs(f.top - from) > 1)
      assert.ok(!moved, `${label}: the first card moved from ${from} to ${moved?.top} px as the rest was drawn`)
      const shift = shifts.filter(s => s.t >= partial[partial.length - 1].t).reduce((sum, s) => sum + s.value, 0)
      assert.ok(shift < 0.005, `${label}: layout shift ${shift.toFixed(3)} as the rest was drawn`)
    })
  }

  for (const size of [PHONE, DESKTOP]) {
    const name = size === PHONE ? 'phone' : 'desktop'
    // 3. Days.
    await check(`${name} ?day=`, size, { path: `/?day=${linkedDay}` }, async ({ page, allDrawn }) => {
      await allDrawn()
      await page.waitForTimeout(1500)
      const top = await topOf(page, `feed-day-${linkedDay}`)
      assert.ok(top >= -2 && top < 200, `${name}: a ?day= link left its day at ${top} px`)
    })
    await check(`${name} pick a day at once`, size, { cpu: 4 }, async ({ page, phone, allDrawn, frames }) => {
      const cell = `${phone ? 'strip' : 'calendar'}-day-${linkedDay}`
      await page.evaluate(id => /** @type {HTMLElement} */ (document.querySelector(`[data-testid="${id}"]`)).click(), cell)
      const total = await allDrawn()
      await page.waitForTimeout(2500)
      const { frames: seen } = await frames()
      if (seen[0].n >= total) console.log(`  (${name}: the rest was drawn before the tap)`)
      const top = await topOf(page, `feed-day-${linkedDay}`)
      assert.ok(top >= -2 && top < 200, `${name}: a day picked before the rest was drawn is at ${top} px`)
    })
    // 4. Back and reload.
    await check(`${name} Back and reload`, size, {}, async ({ page, phone, served, allDrawn }) => {
      const total = await allDrawn()
      if (phone) await page.evaluate(() => window.scrollTo(0, 5000))
      else {
        // The browser drops or delays a wheel while the page is busy, so turn it until the feed moves.
        await page.mouse.move(600, 500)
        for (let i = 0; i < 20 && await offsetOf(page) === 0; i++) {
          await page.mouse.wheel(0, 5000)
          await page.waitForTimeout(500)
        }
      }
      await page.waitForTimeout(300)
      const reached = await offsetOf(page)
      assert.ok(reached > 3000, `${name}: the feed scrolled only to ${reached}`)
      await page.waitForTimeout(600)
      const before = await offsetOf(page)
      assert.ok(before >= reached, `${name}: the feed jumped back from ${reached} to ${before}`)
      const go = phone ? 'events-search-button' : 'top-bar-search'
      // The phone's search pill is above the window after a scroll: click it without scrolling to it.
      await page.getByTestId(go).first().evaluate(n => /** @type {HTMLElement} */ (n).click())
      await page.waitForFunction(() => location.pathname !== '/', null, { timeout: 10_000 })
      await page.waitForTimeout(500)
      await page.evaluate(() => { /** @type {any} */ (window).__feed.frames = [] })
      await page.goBack()
      await page.waitForFunction(() => location.pathname === '/', null, { timeout: 10_000 })
      await page.waitForTimeout(900)
      const after = await offsetOf(page)
      assert.ok(Math.abs(after - before) <= 5, `${name}: Back came to ${after}, not ${before}`)
      const tops = await page.evaluate(() => /** @type {any} */ (window).__feed.frames.filter(f => f.shown).map(f => f.top))
      const last = tops[tops.length - 1]
      const wrong = tops.filter(t => Math.abs(t - last) > 5)
      assert.equal(wrong.length, 0, `${name}: Back showed ${wrong.length} frames at another offset (${wrong[0]}, not ${last})`)
      // Scrolling may have loaded the next month; a reload starts with this one again.
      served.clear()
      await page.reload({ waitUntil: 'load' })
      await page.locator(CARD).first().waitFor({ timeout: 60_000 })
      const again = await allDrawn()
      assert.ok(again >= total, `${name}: a reload shows ${again} games, not ${total}`)
      assert.equal(await offsetOf(page), 0, `${name}: a reload opens at the top`)
    })
  }
} finally {
  await browser.close()
  await server.close()
}

if (failures.length) {
  console.error(`Feed at its real size: ${failures.length} failed\n  ${failures.join('\n  ')}`)
  process.exit(1)
}
console.log('Feed at its real size: every check passed')
