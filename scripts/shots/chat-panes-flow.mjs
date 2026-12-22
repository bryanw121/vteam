#!/usr/bin/env node
// Chat on wide web is Messenger's layout (Dec 21 2026): every chat on the left, the open one in the
// middle. On the mocked export (`--dist dist-mock`), at tablet and desktop widths: Chat opens the
// newest chat by itself, the list stays put (same scroll, same element) while the chat in the middle
// changes, the open chat is highlighted, an unsent message waits in its own chat and never shows in another, only one room is
// mounted, the room has no back arrow, and browsing chats adds nothing to the browser's history. On a phone the list and the chat stay two screens. `--out <dir>` keeps screenshots.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect } from '@playwright/test'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow, TIME_ZONE } from './fixtures/time.mjs'
import { IDS } from './fixtures/index.mjs'

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist'))
const path = page => new URL(page.url()).pathname
let browser

async function open(viewport, run) {
  const context = await browser.newContext({ viewport, timezoneId: TIME_ZONE, locale: 'en-US', colorScheme: args.scheme === 'dark' ? 'dark' : 'light' })
  const now = defaultNow()
  await context.clock.install({ time: now })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  try {
    await installSupabaseMock(page, { now, signedIn: true, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
    await run(page)
    assert.deepEqual(errors, [], 'page errors')
  } finally {
    await context.close()
  }
}

try {
  browser = await launchChromium()
  for (const [name, viewport] of [['tablet', { width: 768, height: 900 }], ['desktop', { width: 1280, height: 800 }], ['wide', { width: 1920, height: 1000 }]]) {
    await open(viewport, async page => {
      const shot = async step => { if (out) await page.screenshot({ path: `${out}/${name}-${step}.png` }) }
      const pane = page.getByTestId('chat-pane')
      const input = page.getByRole('textbox', { name: 'Message' })
      const current = pane.locator('[aria-current="true"]')

      await page.goto(`${server.url}/`, { waitUntil: 'load' })
      await page.getByTestId('top-bar-tab-chat').waitFor({ timeout: 20_000 })
      const entries = await page.evaluate(() => history.length)
      await page.getByTestId('top-bar-tab-chat').click()
      await page.waitForURL(/\/chat\/[^/]+$/, { timeout: 20_000 })
      await expect(input).toBeVisible({ timeout: 20_000 })
      await expect(current).toHaveCount(1)
      const rows = pane.getByTestId('conversation-row')
      assert.equal(await rows.first().getAttribute('aria-current'), 'true', `${name}: Chat opens the newest chat, the first row`)
      await page.waitForTimeout(1200)
      await shot('1-opened')

      const [list, room] = [await pane.boundingBox(), await input.boundingBox()]
      assert.ok(list.x <= 1 && list.x + list.width <= room.x, `${name}: the list is on the left, beside the open chat`)
      assert.equal(await page.getByRole('button', { name: 'Back to chats' }).count(), 0, `${name}: no back arrow beside the list`)

      // Another chat swaps the middle; the list is the same element and keeps its order.
      const names = () => rows.evaluateAll(els => els.map(e => e.textContent.slice(0, 8)))
      const order = await names()
      await pane.evaluate(el => { el.dataset.kept = 'yes' })
      await input.fill('half a thought')
      const first = path(page)
      const target = first.endsWith(IDS.conversation.jordan) ? 'Priya' : 'Jordan'
      await rows.filter({ hasText: target }).first().click()
      await page.waitForURL(u => u.pathname !== first, { timeout: 10_000 })
      await expect(page.getByTestId('dm-header-profile').filter({ visible: true })).toContainText(target)
      await expect(current).toContainText(target)
      await expect(input).toHaveCount(1)
      assert.equal(await input.inputValue(), '', `${name}: a draft stays with its own chat`)
      assert.equal(await pane.getAttribute('data-kept'), 'yes', `${name}: the list isn't rebuilt when the chat changes`)
      await page.waitForTimeout(1500)
      assert.deepEqual(await names(), order, `${name}: opening a chat doesn't move its row`)
      await shot('2-switched')

      // Back in the first chat the unsent message is there; once sent it is gone for good.
      const other = path(page)
      await pane.locator(`[data-testid="conversation-row"]`).nth(0).click()
      await page.waitForURL(u => u.pathname !== other, { timeout: 10_000 })
      await expect(input).toHaveValue('half a thought')
      await input.press('Enter')
      await expect(input).toHaveValue('')
      await rows.filter({ hasText: target }).first().click()
      await page.waitForURL(u => u.pathname === other, { timeout: 10_000 })
      await expect(input).toHaveValue('')
      assert.equal(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes('half a thought')), false, `${name}: a draft is never saved to the device`)

      assert.equal(await page.evaluate(() => history.length), entries, `${name}: chats looked at don't pile up behind Back`)
    })
    console.log(`  chat-panes ${name}: ok`)
  }

  await open({ width: 390, height: 844 }, async page => {
    await page.goto(`${server.url}/chat`, { waitUntil: 'load' })
    const row = page.getByTestId('conversation-row').filter({ visible: true }).first()
    await row.waitFor({ timeout: 20_000 })
    await page.waitForTimeout(1000)
    assert.equal(path(page), '/chat', 'phone: Chat stays on the list')
    assert.equal(await page.getByTestId('chat-pane').count(), 0, 'phone: no pane')
    await row.click()
    await page.waitForURL(/\/chat\/[^/]+$/)
    await page.getByRole('button', { name: 'Back to chats' }).click()
    await page.waitForURL(u => u.pathname === '/chat')
  })
  console.log('  chat-panes phone: ok')
} finally {
  await browser?.close()
  await server.close?.()
}
