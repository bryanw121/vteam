#!/usr/bin/env node
// Settings → Display's text size slider (#605), before merge: on the mocked export, a phone (real
// touch) and a desktop (mouse and keyboard). Dragging moves the preview card through the sizes while
// the finger holds, without changing the rest of the app; letting go applies the size app-wide and
// saves it; tapping a stop and ←/→ keys work too; the page never scrolls sideways at Largest on a
// 320-px phone. `--out <dir>` keeps screenshots.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow } from './fixtures/time.mjs'

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist'))
const failures = []
let browser

/** Font size of the preview's body line, and of the screen's own caption under the slider. */
const px = (page, testId, pattern) => page.getByTestId(testId).evaluate((el, src) => {
  const re = new RegExp(src)
  const t = [el, ...el.querySelectorAll('div')].find(d => d.childElementCount === 0 && re.test(d.textContent ?? ''))
  return t ? parseFloat(getComputedStyle(t).fontSize) : NaN
}, pattern)
const preview = page => px(page, 'text-size-preview', 'Two courts')
const stored = page => page.evaluate(() => localStorage.getItem('vteam.textSize'))
const checked = page => page.locator('[aria-checked="true"][data-testid^="text-size-"]').getAttribute('data-testid')

try {
  browser = await launchChromium()
  for (const surface of ['phone', 'desktop']) {
    const phone = surface === 'phone'
    const context = await browser.newContext(phone
      ? { viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true, timezoneId: 'America/Chicago' }
      : { viewport: { width: 1280, height: 900 }, timezoneId: 'America/Chicago' })
    await context.clock.install({ time: defaultNow() })
    const page = await context.newPage()
    try {
      await installSupabaseMock(page, { now: defaultNow(), signedIn: true, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
      await page.goto(`${server.url}/settings/display`, { waitUntil: 'load' })
      await page.getByTestId('text-size-slider').waitFor({ timeout: 60_000 })
      await page.getByTestId('text-size-slider').scrollIntoViewIfNeeded()
      await page.waitForTimeout(500)
      const base = await preview(page)
      const caption = await px(page, 'appearance-note', '.')
      const track = await page.getByTestId('text-size-slider').boundingBox()
      const y = track.y + track.height / 2
      const from = { x: track.x + track.width * 0.2, y }
      const to = { x: track.x + track.width, y }

      let held = { preview: 0, caption: 0, stored: null, y: 0 }
      const look = async () => {
        await page.waitForTimeout(150)
        held = { preview: await preview(page), caption: await px(page, 'appearance-note', '.'), stored: await stored(page), y: (await page.getByTestId('text-size-slider').boundingBox()).y }
        if (out) await page.screenshot({ path: `${out}/${surface}-dragging.png` })
      }
      if (phone) {
        const cdp = await context.newCDPSession(page)
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
        for (let i = 1; i <= 12; i++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * i) / 12, y }] })
          await page.waitForTimeout(16)
        }
        await look()
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      } else {
        await page.mouse.move(from.x, y)
        await page.mouse.down()
        await page.mouse.move(to.x, y, { steps: 12 })
        await look()
        await page.mouse.up()
      }
      assert.ok(Math.abs(held.preview - base * 2) < 1, `${surface}: the preview follows the finger to Largest (${held.preview} vs ${base})`)
      assert.ok(Math.abs(held.caption - caption) < 0.5, `${surface}: the rest of the app waits for the finger to lift (${held.caption} vs ${caption}, saved ${held.stored})`)
      assert.ok(Math.abs(held.y - track.y) < 2, `${surface}: the slider stays under the finger while the preview grows (moved ${Math.round(held.y - track.y)} px)`)
      assert.notEqual(held.stored, 'largest', `${surface}: nothing is saved mid-drag`)
      await page.waitForTimeout(300)
      assert.equal(await stored(page), 'largest', `${surface}: letting go saves Largest`)
      assert.ok((await px(page, 'appearance-note', '.')) > caption * 1.8, `${surface}: letting go applies the size app-wide`)
      assert.equal(await checked(page), 'text-size-largest', `${surface}: the Largest stop reads as picked`)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      assert.ok(overflow <= 0, `${surface}: no sideways scroll at Largest (${overflow} px)`)

      if (phone) {
        await page.getByTestId('text-size-default').tap({ force: true })
      } else {
        await page.getByTestId('text-size-default').click({ force: true })
        await page.getByTestId('text-size-default').focus()
        await page.keyboard.press('ArrowRight')
        await page.waitForTimeout(200)
        assert.equal(await stored(page), 'large', 'desktop: → steps one size up')
        await page.keyboard.press('ArrowLeft')
      }
      await page.waitForTimeout(300)
      assert.equal(await stored(page), 'default', `${surface}: a tap (or ←) goes back to Default`)
      assert.ok(Math.abs((await preview(page)) - base) < 0.5, `${surface}: and the preview with it`)
      console.log(`ok ${surface}`)
    } catch (e) {
      failures.push(e.message.split('\n')[0])
      if (out) await page.screenshot({ path: `${out}/${surface}-failure.png` }).catch(() => {})
    } finally {
      await context.close()
    }
  }
} finally {
  await browser?.close()
  server.close()
}
if (failures.length) {
  console.error(`Text size slider: ${failures.length} problem(s)\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('Text size slider: preview follows the finger, release applies and saves, taps and keys work')
