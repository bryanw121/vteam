#!/usr/bin/env node
// Events feed: the city control ("Austin ▾" next to the month on phones, "Games around <city> · Change" on desktop; #339). On the mocked export (`--dist dist-mock`),
// as a guest and signed in, phone and desktop: the line names the city /api/where answers, the
// sheet lists the covered cities and marks the nearest, picking one updates the line and survives
// a reload, "Use my location" (web) picks the nearest city to the device and marks it nearest,
// a location pick follows the device on the next visit, and a first open picks the device's city. `--out <dir>` keeps screenshots.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect } from '@playwright/test'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow } from './fixtures/time.mjs'

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist'))
let browser
const failures = []
try {
  browser = await launchChromium()
  for (const [surface, viewport] of [['mobile', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 800 }]]) {
    for (const signedIn of [false, true]) {
      const who = `${surface}/${signedIn ? 'signed-in' : 'guest'}`
      const context = await browser.newContext({ viewport, timezoneId: 'America/Chicago', geolocation: { latitude: 29.79, longitude: -95.82 }, permissions: ['geolocation'] })
      const now = defaultNow()
      await context.clock.install({ time: now })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      try {
        await installSupabaseMock(page, { now, signedIn, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
        // The visitor's network is near Dallas.
        await page.route(u => /\/api\/where\b/.test(u.pathname), r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"region":"dallas"}' }))
        await page.goto(`${server.url}/`, { waitUntil: 'load' })
        const line = page.getByTestId('feed-city').locator('visible=true')
        // A guest opens on the city near their network; the fixture member's home city (Austin) wins.
        const first = signedIn ? 'Austin' : 'Dallas', other = signedIn ? 'dallas' : 'austin', otherName = signedIn ? 'Dallas' : 'Austin'
        await expect(line).toContainText(first, { timeout: 20000 })
        if (out) await page.screenshot({ path: `${out}/${surface}-${signedIn ? 'signed-in' : 'guest'}-line.png` })
        await line.click()
        const sheet = page.getByTestId('bottom-sheet')
        await expect(sheet).toContainText('Show games around')
        if (!signedIn) await expect(page.getByTestId('feed-city-dallas')).toContainText('Nearest to you')
        await expect(page.getByTestId(`feed-city-${first.toLowerCase()}`)).toHaveAttribute('aria-checked', 'true')
        if (out) await page.screenshot({ path: `${out}/${surface}-${signedIn ? 'signed-in' : 'guest'}-sheet.png` })
        await page.getByTestId(`feed-city-${other}`).click()
        await expect(line).toContainText(otherName)
        await page.reload({ waitUntil: 'load' })
        await expect(page.getByTestId('feed-city').locator('visible=true')).toContainText(otherName, { timeout: 20000 })
        // "Use my location": the device is in Katy, so Houston.
        await page.getByTestId('feed-city').locator('visible=true').click()
        await page.getByTestId('feed-city-locate').click()
        await expect(page.getByTestId('feed-city').locator('visible=true')).toContainText('Houston', { timeout: 10000 })
        // The device is the nearest city now, whatever the network said (Nov 30 2026: "Nearest to
        // you" stayed on Dallas after a drive to Austin).
        await page.getByTestId('feed-city').locator('visible=true').click()
        await expect(page.getByTestId('feed-city-houston')).toContainText('Nearest to you')
        await page.keyboard.press('Escape')
        await page.getByTestId('bottom-sheet').locator('visible=true').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {})
        // A location pick follows the device: the next visit, from Austin, shows Austin.
        await context.setGeolocation({ latitude: 30.27, longitude: -97.74 })
        await page.reload({ waitUntil: 'load' })
        await expect(page.getByTestId('feed-city').locator('visible=true')).toContainText('Austin', { timeout: 20000 })
        assert.deepEqual(errors, [], `${who}: page errors`)
        console.log(`ok ${who}`)
      } catch (e) {
        failures.push(`${who}: ${e.message.split('\n')[0]}`)
        if (out) await page.screenshot({ path: `${out}/${surface}-${signedIn ? 'signed-in' : 'guest'}-FAIL.png` }).catch(() => {})
      } finally {
        await context.close()
      }
    }
  }
  // On open, vteam checks where the device is (Dec 5 2026): with no city picked from the list, a
  // first visit shows the device's city without a tap, over the home city and the network's guess.
  for (const signedIn of [false, true]) {
    const who = `open/${signedIn ? 'signed-in' : 'guest'}`
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Chicago', geolocation: { latitude: 29.79, longitude: -95.82 }, permissions: ['geolocation'] })
    const now = defaultNow()
    await context.clock.install({ time: now })
    await context.addInitScript(() => { try { localStorage.setItem('vteam.locateOnOpen', 'on') } catch {} })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    try {
      await installSupabaseMock(page, { now, signedIn, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
      await page.route(u => /\/api\/where\b/.test(u.pathname), r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"region":"dallas"}' }))
      await page.goto(`${server.url}/`, { waitUntil: 'load' })
      await expect(page.getByTestId('feed-city').locator('visible=true')).toContainText('Houston', { timeout: 20000 })
      assert.equal(await page.evaluate(() => localStorage.getItem('vteam.locationAsked')), '1', `${who}: remembers it asked`)
      // A city picked from the list stays put on the next open.
      await page.getByTestId('feed-city').locator('visible=true').click()
      await page.getByTestId('feed-city-austin').click()
      await page.reload({ waitUntil: 'load' })
      await expect(page.getByTestId('feed-city').locator('visible=true')).toContainText('Austin', { timeout: 20000 })
      assert.deepEqual(errors, [], `${who}: page errors`)
      console.log(`ok ${who}`)
    } catch (e) {
      failures.push(`${who}: ${e.message.split('\n')[0]}`)
    } finally {
      await context.close()
    }
  }
} finally {
  await browser?.close()
  await server.close()
}
if (failures.length) { console.error(failures.join('\n')); process.exit(1) }
console.log('Feed city: all good.')
