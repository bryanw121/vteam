#!/usr/bin/env node
// One answer everywhere (#642): a join or a leave on one surface shows on the others on the first
// frame, without waiting for a refetch. On the mocked export, phone and desktop:
//   1. Chat card → Join game: the card says "You're going"; its game page shows Leave game.
//   2. Game page → Leave game → Back: the chat card says "Join game" again straight away.
// And (#643) opening the chat reads the game with its message: no events / event_attendees read
// for the card, and the card is never drawn as its grey loading box.
// Before #642 the chat card kept its old answer for 30 s after a change on the game page.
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

const cardLabel = page => page.getByTestId('chat-game-card').first().evaluate(card => {
  const a = card.querySelector('[data-testid="chat-game-action"], [data-testid="chat-game-status"]')
  return (a?.textContent ?? '').trim()
})

try {
  browser = await launchChromium()
  for (const surface of ['phone', 'desktop']) {
    const phone = surface === 'phone'
    const context = await browser.newContext(phone
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'America/Chicago' }
      : { viewport: { width: 1280, height: 900 }, timezoneId: 'America/Chicago' })
    const now = defaultNow()
    await context.clock.install({ time: now })
    const page = await context.newPage()
    try {
      await installSupabaseMock(page, { now, signedIn: true, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
      const cardReads = []
      page.on('request', r => { if (r.method() === 'GET' && /\/rest\/v1\/(events|event_attendees)\?/.test(r.url())) cardReads.push(r.url()) })
      await page.goto(`${server.url}/chat/${IDS.conversation.priya}`, { waitUntil: 'load' })
      await page.getByTestId('chat-game-card').first().waitFor({ timeout: 60_000 })
      await page.waitForTimeout(500)
      assert.deepEqual(cardReads, [], `${surface}: the game card came with its message (#643), no extra reads`)
      assert.equal(await page.getByTestId('chat-game-loading').count(), 0, `${surface}: no grey loading box`)
      assert.equal(await cardLabel(page), 'Join game', `${surface}: the card starts on Join game`)

      // 1. Join from the chat card.
      await page.getByTestId('chat-game-action').first().click()
      await page.waitForFunction(() => /You're going/.test(document.querySelector('[data-testid="chat-game-card"]')?.textContent ?? ''), null, { timeout: 10_000 })
      await page.getByTestId('chat-game-details').first().click()
      await page.getByTestId('leave-event').waitFor({ timeout: 30_000 })
      if (out) await page.screenshot({ path: `${out}/${surface}-page-joined.png` })

      // 2. Leave on the game page, then Back: the card must already say Join game.
      await page.getByTestId('leave-event').click()
      const confirm = page.getByTestId('leave-confirm')
      if (await confirm.isVisible({ timeout: 3_000 }).catch(() => false)) await confirm.click()
      await page.getByTestId('join-event').waitFor({ timeout: 15_000 })
      // No refetch can answer before the first frame: every read after this point is held.
      await page.route('**/rest/v1/**', route => (route.request().method() === 'GET' ? new Promise(() => {}) : route.fallback()))
      await page.getByTestId('event-back-button').click()
      await page.getByTestId('chat-game-card').first().waitFor({ timeout: 15_000 })
      const label = await cardLabel(page)
      if (out) await page.screenshot({ path: `${out}/${surface}-chat-after-leave.png` })
      assert.equal(label, 'Join game', `${surface}: back in the chat the card says Join game at once (got "${label}")`)
      console.log(`  ${surface}: ok`)
    } catch (e) {
      failures.push(e instanceof Error ? e.message : String(e))
      if (out) await page.screenshot({ path: `${out}/${surface}-failed.png` }).catch(() => {})
    } finally {
      await context.close()
    }
  }
} finally {
  await browser?.close()
  await server.close()
}

if (failures.length) {
  console.error(`Join sync: ${failures.length} failed\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('Join sync: a join and a leave show on every surface at once.')
