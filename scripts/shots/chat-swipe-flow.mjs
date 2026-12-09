#!/usr/bin/env node
// Swipe a chat left to see each message's time (Dec 8 2026, like iMessage), before merge: on the
// mocked export, a DM on a phone (real touch events) and a desktop (a mouse drag). While the finger
// holds, every message's time shows and your own bubbles slide left; on release the times go and the
// bubbles come back, and a quick second swipe shows them again; an up/down drag still scrolls the chat. Also holds the Messenger-like width:
// a DM bubble starts within 16 px of the screen's edge. `--out <dir>` keeps screenshots.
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

/** Times drawn on screen right now (the swipe column; at rest there are none). */
const visibleTimes = page => page.getByTestId('chat-swipe-area').evaluate(root => {
  const r = root.getBoundingClientRect()
  return [...root.querySelectorAll('div')].filter(el => el.childElementCount === 0 && /^\d{1,2}:\d{2}\s?[AP]M$/.test(el.textContent.trim()))
    .filter(el => { const b = el.getBoundingClientRect(); return b.width > 0 && b.left >= r.left && b.right <= r.right + 1 && Number(getComputedStyle(el.closest('[style*="opacity"]') ?? el).opacity) > 0.5 })
    .length
})
const bubbleX = (page, text) => page.getByText(text, { exact: true }).first().evaluate(el => el.getBoundingClientRect().right)

async function touchDrag(cdp, page, from, to, { steps = 12, hold } = {}) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }] })
    await page.waitForTimeout(16)
  }
  if (hold) await hold()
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
      await page.goto(`${server.url}/chat/${IDS.conversation.jordan}`, { waitUntil: 'load' })
      const own = 'Emma and I are in! We\'re Sets on the Beach'
      await page.getByText(own, { exact: true }).first().waitFor({ timeout: 60_000 })
      await page.waitForTimeout(800)
      const area = await page.getByTestId('chat-swipe-area').boundingBox()
      assert.equal(await visibleTimes(page), 0, `${surface}: no times under messages at rest`)
      if (phone) {
        const right = await bubbleX(page, own)
        assert.ok(area.x + area.width - right <= 16, `${surface}: your bubble reaches within 16 px of the edge (${Math.round(area.x + area.width - right)} px)`)
      }
      const restX = await bubbleX(page, own)
      const y = area.y + area.height * 0.6
      let held = { times: 0, x: restX }
      const look = async () => {
        await page.waitForTimeout(150)
        held = { times: await visibleTimes(page), x: await bubbleX(page, own) }
        if (out) await page.screenshot({ path: `${out}/${surface}-swiped.png` })
      }
      if (phone) {
        const cdp = await context.newCDPSession(page)
        await touchDrag(cdp, page, { x: area.x + area.width * 0.8, y }, { x: area.x + area.width * 0.3, y }, { hold: look })
      } else {
        await page.mouse.move(area.x + area.width * 0.8, y)
        await page.mouse.down()
        await page.mouse.move(area.x + area.width * 0.3, y, { steps: 12 })
        await look()
        await page.mouse.up()
      }
      assert.ok(held.times >= 3, `${surface}: swiping left shows each message's time (${held.times} shown)`)
      assert.ok(held.x < restX - 30, `${surface}: your bubbles slide left with the finger (${Math.round(restX - held.x)} px)`)
      await page.waitForTimeout(700)
      assert.equal(await visibleTimes(page), 0, `${surface}: letting go hides the times again`)
      assert.ok(Math.abs((await bubbleX(page, own)) - restX) < 2, `${surface}: letting go brings the bubbles back`)

      if (phone) {
        // Two swipes in quick succession: the second still shows the times (Dec 8 2026: the first
        // swipe's interrupted spring-back hid them under the finger).
        const cdp = await context.newCDPSession(page)
        const from = { x: area.x + area.width * 0.8, y }, to = { x: area.x + area.width * 0.3, y }
        await touchDrag(cdp, page, from, to, { steps: 6 })
        await page.waitForTimeout(40)
        let again = 0
        await touchDrag(cdp, page, from, to, { steps: 6, hold: async () => { await page.waitForTimeout(250); again = await visibleTimes(page) } })
        assert.ok(again >= 3, `phone: a quick second swipe still shows the times (${again} shown)`)
        await page.waitForTimeout(700)

        // Up and down still scrolls the chat.
        const scrolled = () => page.getByTestId('chat-swipe-area').evaluate(root => {
          const n = [...root.querySelectorAll('*')].find(el => el.scrollHeight > el.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowY))
          return n ? n.scrollTop : window.scrollY
        })
        const before = await scrolled()
        await touchDrag(cdp, page, { x: area.x + area.width / 2, y: area.y + 120 }, { x: area.x + area.width / 2 + 4, y: area.y + 420 }, { steps: 16 })
        await page.waitForTimeout(500)
        assert.notEqual(await scrolled(), before, 'phone: a downward drag still scrolls the chat')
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
  console.error(`Chat swipe: ${failures.length} problem(s)\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('Chat swipe: times show while swiping and hide on release, bubbles reach the edges, scroll kept')
