#!/usr/bin/env node
// Pull to refresh on a phone, before merge (#490). The nightly real-phone run
// (.github/workflows/mobile-browsers.yml) failed "pull at top refetches the feed" on Dec 2-3 2026
// and the PRs that caused it were already merged. This drives the same gestures on the mocked
// export (`--dist dist-mock`) with real touch events in a phone-sized Chromium, guest and signed
// in: a long pull at the top refetches the feed and shows the spinner, a short pull doesn't, and a
// pull while scrolled down only scrolls. `--out <dir>` keeps screenshots.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow } from './fixtures/time.mjs'
import { FEED_READ_RE, PULL_TRAVEL_CSS } from '../../e2e/mobile/outcome.mjs'

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist'))
const failures = []
let browser

/** A one-finger drag from y0 down by `travel` CSS px, as touch events. */
async function drag(cdp, page, y0, travel) {
  const x = 12
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] })
  for (let i = 1; i <= 20; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + Math.round((travel * i) / 20) }] })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

try {
  browser = await launchChromium()
  for (const signedIn of [false, true]) {
    const who = signedIn ? 'signed-in' : 'guest'
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'America/Chicago' })
    const now = defaultNow()
    const page = await context.newPage()
    let feedReads = 0
    page.on('request', r => { if (FEED_READ_RE.test(r.url())) feedReads++ })
    try {
      await installSupabaseMock(page, { now, signedIn, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
      await page.goto(`${server.url}/`, { waitUntil: 'load' })
      await page.getByTestId('feed-filter-button').first().waitFor({ timeout: 60_000 })
      await page.waitForTimeout(2500)
      const cdp = await context.newCDPSession(page)
      const y0 = Math.round(844 * 0.35)

      let before = feedReads
      await drag(cdp, page, y0, PULL_TRAVEL_CSS.long)
      await page.waitForTimeout(2500)
      if (out) await page.screenshot({ path: `${out}/${who}-after-pull.png` })
      assert.ok(feedReads > before, `${who}: a long pull at the top refetches the feed`)

      before = feedReads
      await drag(cdp, page, y0, PULL_TRAVEL_CSS.short)
      await page.waitForTimeout(2000)
      assert.equal(feedReads, before, `${who}: a short pull doesn't refetch`)

      await page.evaluate(() => { document.body.style.minHeight = '6000px'; window.scrollTo(0, 800) })
      await page.waitForTimeout(400)
      before = feedReads
      await drag(cdp, page, y0, PULL_TRAVEL_CSS.long)
      await page.waitForTimeout(2000)
      assert.equal(feedReads, before, `${who}: a pull while scrolled down doesn't refetch`)
      console.log(`ok ${who}`)
    } catch (e) {
      failures.push(e.message.split('\n')[0])
      if (out) await page.screenshot({ path: `${out}/${who}-failure.png` }).catch(() => {})
    } finally {
      await context.close()
    }
  }
} finally {
  await browser?.close()
  server.close()
}
if (failures.length) {
  console.error(`Pull to refresh: ${failures.length} problem(s)\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('Pull to refresh: phone pulls refresh, short and mid-scroll pulls don\'t')
