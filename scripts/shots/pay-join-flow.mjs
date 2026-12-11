#!/usr/bin/env node
// Pay to join as a second player (#669): what Bryan checked by hand on Dec 3 2026, on every PR that
// touches join or pay. On the mocked export (whose pay-to-join triggers hold the spot like the
// server, lib/paymentTriggers.mjs), phone and desktop, with Supabase answering at once and 800 ms late:
//   1. Grass Triples ($12, paid on Squarespace, hosted by someone else): Join · $12.
//   2. Tap Join: on no frame does the page say "You're going" or show Leave game before paying;
//      the pay sheet opens by itself.
//   3. Close the sheet: the footer has Pay $12 · m:ss and Give up spot, and no Leave game.
//   4. Give up spot (confirm in the leave sheet): no pay sheet opens, and Join · $12 is back.
// `--out <dir>` keeps screenshots.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow } from './fixtures/time.mjs'
import { IDS } from './fixtures/index.mjs'

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist'))
const failures = []
let browser

/** Starts recording, on every animation frame, what a player could have read before paying. */
const startFrames = page => page.evaluate(() => {
  const w = /** @type {any} */ (window)
  w.__payFrames = { going: 0, leave: 0, sheet: 0, frames: 0, stop: false }
  const tick = () => {
    const f = w.__payFrames
    if (f.stop) return
    f.frames += 1
    if (/You're going/.test(document.body.innerText)) f.going += 1
    if (document.querySelector('[data-testid="leave-event"]')) f.leave += 1
    if (document.querySelector('[data-testid="bottom-sheet"] [data-testid="pay-held"]')) f.sheet += 1
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})
const stopFrames = page => page.evaluate(() => { const f = /** @type {any} */ (window).__payFrames; f.stop = true; return f })
const sheetPay = page => page.locator('[data-testid="bottom-sheet"] [data-testid="pay-held"]')

try {
  browser = await launchChromium()
  for (const surface of ['phone', 'desktop']) {
    for (const delay of [0, 800]) {
      const label = `${surface}${delay ? ` +${delay} ms` : ''}`
      const phone = surface === 'phone'
      const context = await browser.newContext(phone
        ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'America/Chicago' }
        : { viewport: { width: 1280, height: 860 }, timezoneId: 'America/Chicago' })
      const now = defaultNow()
      await context.clock.install({ time: now })
      const page = await context.newPage()
      const shot = async name => { if (out) await page.screenshot({ path: `${out}/${surface}-${delay}-${name}.png` }) }
      try {
        await installSupabaseMock(page, { now, signedIn: true, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
        if (delay) await page.route('https://shotsmock.supabase.co/**', async route => { await new Promise(r => setTimeout(r, delay)); await route.fallback() })
        await page.goto(`${server.url}/event/${IDS.event.grassTriples}`, { waitUntil: 'load' })
        const join = page.getByTestId('join-event')
        await join.waitFor({ timeout: 60_000 })
        await page.waitForTimeout(500)
        assert.match((await join.innerText()).trim(), /^Join · \$12$/, `${label}: the footer offers Join · $12`)

        // 1-2. Join: never "you're in" before paying, and the pay sheet opens by itself.
        await startFrames(page)
        await join.click()
        await sheetPay(page).waitFor({ timeout: 20_000 })
        await page.waitForTimeout(300)
        const joined = await stopFrames(page)
        await shot('sheet')
        assert.equal(joined.going, 0, `${label}: "You're going" showed on ${joined.going} of ${joined.frames} frames before paying`)
        assert.equal(joined.leave, 0, `${label}: Leave game showed on ${joined.leave} of ${joined.frames} frames before paying`)

        // 3. Close the sheet: Pay · countdown and Give up spot in the footer.
        // The sheet's close button (desktop) or a tap on the dimmed page above it (phone).
        const close = page.getByTestId('bottom-sheet-close').first()
        if (await close.isVisible().catch(() => false)) await close.click()
        else await page.getByTestId('bottom-sheet-backdrop').first().click({ position: { x: 20, y: 40 } })
        await sheetPay(page).waitFor({ state: 'detached', timeout: 10_000 })
        const pay = page.getByTestId('pay-held-button')
        await pay.waitFor({ timeout: 10_000 })
        assert.match((await pay.innerText()).trim(), /^Pay \$12 · \d+:\d\d$/, `${label}: the footer says Pay $12 · m:ss`)
        assert.ok(await page.getByTestId('give-up-spot').isVisible(), `${label}: Give up spot is in the footer`)
        assert.equal(await page.getByTestId('leave-event').count(), 0, `${label}: no Leave game while unpaid`)
        await shot('footer')

        // 4. Give up spot: the leave sheet asks, no pay sheet opens, Join · $12 comes back.
        await startFrames(page)
        await page.getByTestId('give-up-spot').click()
        const confirm = page.getByTestId('leave-confirm')
        if (await confirm.isVisible({ timeout: 3_000 }).catch(() => false)) await confirm.click()
        await page.waitForFunction(() => /^Join · \$12$/.test((document.querySelector('[data-testid="join-event"]')?.textContent ?? '').trim()), null, { timeout: 20_000 })
        await page.waitForTimeout(500)
        const left = await stopFrames(page)
        await shot('left')
        assert.equal(left.sheet, 0, `${label}: the pay sheet showed on ${left.sheet} frames after giving up the spot`)
        assert.match((await page.getByTestId('join-event').innerText()).trim(), /^Join · \$12$/, `${label}: Join · $12 is back`)
        console.log(`  ${label}: ok`)
      } catch (e) {
        failures.push(e instanceof Error ? e.message.split('\n')[0] : String(e))
        await shot('failed').catch(() => {})
      } finally {
        await context.close()
      }
    }
  }
} finally {
  await browser?.close()
  await server.close()
}

if (failures.length) {
  console.error(`Pay to join: ${failures.length} failed\n  ${failures.join('\n  ')}`)
  process.exit(1)
}
console.log('Pay to join: every check passed')
