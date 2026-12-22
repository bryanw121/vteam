#!/usr/bin/env node
// Calling a game off (Dec 21 2026: "Delete game" erased it, told nobody and lost paid spots). On the
// mocked export (`--dist dist-mock`), phone and desktop: a host whose game has players is offered
// Cancel, told that players hear about it, and the app asks the server's cancel_event once, never a
// DELETE. The same link then says the game is cancelled and offers no Join and no Edit. What the server
// does with it is supabase/tests/cancel_game.test.sql. `--out <dir>` keeps screenshots.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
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
const browser = await launchChromium()
const gameUrl = `${server.url}/event/${IDS.event.sundaySand}`
const seen = (page, id) => page.getByTestId(id).filter({ visible: true })

async function open(viewport) {
  const context = await browser.newContext({ viewport, timezoneId: TIME_ZONE, locale: 'en-US' })
  const now = defaultNow()
  await context.clock.install({ time: now })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await installSupabaseMock(page, { now, signedIn: true, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
  return { context, page, errors }
}

try {
  for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 860 }]]) {
    const { context, page, errors } = await open(viewport)
    const shot = async step => { if (out) await page.screenshot({ path: `${out}/${name}-${step}.png` }) }
    let cancels = 0
    const deletes = []
    page.on('request', r => { if (r.method() === 'DELETE' && r.url().includes('/rest/v1/events')) deletes.push(r.url()) })
    await page.route('**/rest/v1/rpc/cancel_event*', route => {
      if (route.request().method() === 'OPTIONS') return route.fallback()
      cancels++
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '"cancelled"' })
    })

    await page.goto(gameUrl, { waitUntil: 'load' })
    await seen(page, 'event-more-button').first().waitFor({ timeout: 20_000 })
    await page.waitForTimeout(1500)
    await seen(page, 'event-more-button').first().click()
    await page.getByText('Cancel game', { exact: true }).last().waitFor({ timeout: 5_000 })
    assert.equal(await page.getByText('Delete game', { exact: true }).count(), 0, `${name}: a game with players can't be deleted`)
    await page.getByText('Cancel game', { exact: true }).last().click()
    const dialog = page.getByTestId('delete-event-dialog-panel')
    await dialog.waitFor({ timeout: 5_000 })
    assert.match(await dialog.innerText(), /Players will be told/, `${name}: says players hear about it`)
    await shot('confirm')
    await page.getByTestId('delete-event-dialog-confirm').click()
    await page.waitForTimeout(1500)
    assert.equal(cancels, 1, `${name}: the server is asked once`)
    assert.deepEqual(deletes, [], `${name}: nothing is deleted`)

    // The same link, once cancelled.
    await page.addInitScript(() => {
      const real = window.fetch
      window.fetch = async (...a) => {
        const res = await real(...a)
        if (!String(a[0]?.url ?? a[0]).includes('/rest/v1/events')) return res
        const text = (await res.text()).replace(/"cancelled_at":null/g, '"cancelled_at":"2026-01-01T00:00:00Z"')
        return new Response(text, { status: res.status, headers: res.headers })
      }
    })
    await page.goto(gameUrl, { waitUntil: 'load' })
    await seen(page, 'cancelled-footer').first().waitFor({ timeout: 20_000 })
    await shot('cancelled')
    assert.ok(await seen(page, 'event-cancelled-chip').count(), `${name}: the page says Cancelled`)
    assert.doesNotMatch(await seen(page, 'event-who').first().innerText(), /You're going|left/, `${name}: nobody is "going" to a cancelled game`)
    assert.equal(await seen(page, 'join-event').count(), 0, `${name}: no Join on a cancelled game`)
    assert.equal(await seen(page, 'event-edit-button').count(), 0, `${name}: no Edit on a cancelled game`)
    assert.deepEqual(errors, [], 'page errors')
    await context.close()
    console.log(`  cancel-game ${name}: ok`)
  }
} finally {
  await browser.close()
  await server.close?.()
}
