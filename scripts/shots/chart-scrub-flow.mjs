#!/usr/bin/env node
// Reading a metrics graph by dragging along it (#604), before merge: on the mocked export, the
// admin Live tab on a phone (real touch events) and a desktop (mouse). A sideways drag across
// People online changes its readout from "Latest" to a moment, Visits moves to the same moment,
// and an up/down drag on the graph still scrolls the page. `--out <dir>` keeps screenshots.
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

/** The readout's "when" line (its last child), e.g. "Latest · Sun, Dec 6 · 8 PM". */
const whenOf = (page, name) => page.getByTestId(`metric-value-${name}`).first().evaluate(el => el.lastElementChild?.textContent ?? '')

async function touchDrag(cdp, page, from, to, steps = 12) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }] })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

try {
  browser = await launchChromium()
  for (const surface of ['phone', 'desktop']) {
    const phone = surface === 'phone'
    const context = await browser.newContext(phone
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'America/Chicago' }
      : { viewport: { width: 1280, height: 900 }, timezoneId: 'America/Chicago' })
    const page = await context.newPage()
    try {
      await installSupabaseMock(page, { now: defaultNow(), signedIn: true, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
      await page.goto(`${server.url}/settings/metrics?tab=live`, { waitUntil: 'load' })
      const plot = page.getByTestId('metric-plot-online').first()
      await plot.waitFor({ timeout: 60_000 })
      await page.waitForTimeout(800)
      assert.match(await whenOf(page, 'online'), /^Latest · /, `${surface}: People online starts on its latest point`)
      const box = await plot.boundingBox()
      const y = box.y + box.height / 2
      if (phone) {
        const cdp = await context.newCDPSession(page)
        await touchDrag(cdp, page, { x: box.x + box.width * 0.6, y }, { x: box.x + box.width * 0.25, y })
      } else {
        await page.mouse.move(box.x + box.width * 0.25, y, { steps: 6 })
      }
      await page.waitForTimeout(300)
      const online = await whenOf(page, 'online')
      assert.ok(online && !online.startsWith('Latest'), `${surface}: dragging reads an earlier point (got "${online}")`)
      assert.match(online, /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat), /, `${surface}: the moment says its weekday`)
      assert.equal(await whenOf(page, 'visits'), online, `${surface}: Visits moves to the same moment`)
      if (out) await page.screenshot({ path: `${out}/${surface}-scrubbed.png` })

      if (phone) {
        // Up and down on a graph still scrolls the page.
        // The page or the screen's own scroll view, whichever scrolls.
        const scrolled = () => plot.evaluate(el => {
          let n = el.parentElement
          while (n && !(n.scrollHeight > n.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowY))) n = n.parentElement
          return (n ? n.scrollTop : 0) + window.scrollY
        })
        const before = await scrolled()
        const cdp = await context.newCDPSession(page)
        await touchDrag(cdp, page, { x: box.x + box.width / 2, y: y + 30 }, { x: box.x + box.width / 2 + 4, y: y - 220 }, 16)
        await page.waitForTimeout(500)
        const after = await scrolled()
        assert.ok(after > before, `phone: an upward drag on the graph scrolls the page (${before} → ${after})`)
      }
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
  console.error(`Graph reading: ${failures.length} problem(s)\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('Graph reading: drag and hover read a point, graphs move together, up/down still scrolls')
