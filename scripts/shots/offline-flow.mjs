#!/usr/bin/env node
/**
 * No signal (#556), in the real web export: a player who opened vteam this morning opens it again
 * in a gym with no connection, hours later, with a sign-in token that has expired.
 *
 * - their game opens whole, although they never opened its page: "You're offline", "Saved 2 h ago",
 *   and neither Join nor Leave, only "Needs a connection";
 * - nothing looks sendable (part 4): a comment can be written but not sent, Search and the host form say
 *   they need a connection, and so do Settings, the profile editor and a new chat (part 5); the offline bar
 *   never covers the comment box;
 * - they are still signed in, and nothing kept on the device was deleted (an expired token that
 *   can't be refreshed used to read as a sign-out, which wiped it all);
 * - a game that isn't theirs says it isn't saved, and "See saved games" leads to their games;
 * - their tournament opens whole too, although they never opened it: "Saved 2 h ago", the schedule
 *   with every game, the standings, the announcement, and none of the host's tools (they host it);
 *   one that isn't theirs says it isn't saved and leads to the list; Leagues still lists;
 * - when the connection returns the bar and the chip go and the footer works again, by itself.
 *
 *   node scripts/shots/offline-flow.mjs --dist dist-mock [--out offline-report]
 */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { AUTH_STORAGE_KEY, installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow, TIME_ZONE } from './fixtures/time.mjs'
import { IDS } from './fixtures/index.mjs'

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist'))
const SUPABASE = /shotsmock\.supabase\.co/
const HOUR = 3_600_000
const MINE = IDS.event.tuesdayIndoor
const NOT_MINE = IDS.event.coedSixes
const MY_TOURNAMENT = IDS.tournament.upcoming
const OTHER_TOURNAMENT = IDS.tournament.shared
/** supabase-js retries an expired token at startup and again in getSession, up to 30 s each: the old build signed out after 51 s. */
const TOKEN_GIVES_UP_MS = 62_000
/** Screens that save something, and a control on each that must wait for a connection. */
const SETTINGS = [
  ['/settings/notifications', 'notification-group-my_games'],
  ['/settings/account', 'account-password-email-link'],
  ['/settings/feedback', 'feedback-submit'],
  ['/profile?edit=1', 'profile-save'],
]
const failures = []
let browser

/** Every stored copy as if saved `hours` ago. */
const age = (page, { hours, feedHours }) => page.evaluate(([gamesMs, feedMs]) => {
  const edit = (key, fn) => { const v = JSON.parse(localStorage.getItem(key)); fn(v); localStorage.setItem(key, JSON.stringify(v)) }
  edit('vteam.offlineGames', v => v.games.forEach(g => { g.savedAt -= gamesMs }))
  edit('vteam.offlineTournaments', v => v.tournaments.forEach(t => { t.savedAt -= gamesMs }))
  edit('vteam.feedSnapshot', v => { v.savedAt -= feedMs })
}, [hours * HOUR, feedHours * HOUR])

try {
  browser = await launchChromium()
  for (const surface of ['phone', 'desktop']) {
    const context = await browser.newContext(surface === 'phone'
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: TIME_ZONE }
      : { viewport: { width: 1280, height: 900 }, timezoneId: TIME_ZONE })
    const page = await context.newPage()
    const shot = name => (out ? page.screenshot({ path: `${out}/${surface}-${name}.png` }) : null)
    const shown = (testId, timeout = 20_000) => page.getByTestId(testId).filter({ visible: true }).first().waitFor({ timeout })
    try {
      // This morning: only Events is opened. The games' and tournaments' pages are kept a little later.
      await installSupabaseMock(page, { now: defaultNow(), signedIn: true, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
      await page.goto(`${server.url}/`, { waitUntil: 'load' })
      await shown('event-card', 60_000)
      await page.waitForFunction(id => localStorage.getItem('vteam.offlineGames')?.includes(id), MINE, { timeout: 30_000 })
      await page.waitForFunction(id => localStorage.getItem('vteam.offlineTournaments')?.includes(id) && localStorage.getItem('vteam.querySnapshot')?.includes('tournaments:list'), MY_TOURNAMENT, { timeout: 15_000 })
      await age(page, { hours: 2, feedHours: 13 })
      // The token expired an hour ago. An init script, because the mock writes a fresh session on every load.
      await page.addInitScript(key => {
        const v = JSON.parse(localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify({ ...v, expires_at: Math.floor(Date.now() / 1000) - 3600 }))
      }, AUTH_STORAGE_KEY)
      const refreshes = []
      page.on('request', r => { if (/auth\/v1\/token/.test(r.url())) refreshes.push(r.url()) })

      // In the gym: the server can't be reached. (The app's own files still load: on phones they are installed.)
      const refuse = route => route.abort('internetdisconnected')
      await page.route(SUPABASE, refuse)
      await page.goto(`${server.url}/event/${MINE}`, { waitUntil: 'load' })
      await shown('event-hero-title')
      await shown('server-status-bar')
      await shown('event-saved-chip')
      assert.match(await page.getByTestId('event-saved-chip').first().innerText(), /^Saved 2 h ago$/, `${surface}: the cover says how old the copy is`)
      await shown('join-needs-connection')
      assert.equal(await page.getByTestId('join-event').count() + await page.getByTestId('leave-event').count(), 0, `${surface}: no Join or Leave offline`)
      // supabase-js retries the token refresh for about a minute, then answers "no session": wait that
      // out (once, it's slow). Before #556 the app then signed the player out and deleted the copies.
      if (surface === 'phone') await page.waitForTimeout(TOKEN_GIVES_UP_MS)
      await shown('event-saved-chip', 1_000)
      assert.ok(refreshes.length > 0, `${surface}: the token really was expired (a refresh was tried)`)
      assert.ok(await page.evaluate(() => !!localStorage.getItem('vteam.offlineGames')), `${surface}: the saved games are still on the device`)
      await shot('my-game')
      await page.getByTestId('event-tab-discussion').click()
      const composer = page.getByPlaceholder('Comments need a connection')
      await composer.waitFor({ timeout: 10_000 })
      await composer.fill('On my way')
      assert.ok(await page.getByTestId('comment-send').isDisabled(), `${surface}: a comment can't be sent offline`)
      const [bar, box] = await Promise.all([page.getByTestId('server-status-bar').boundingBox(), composer.boundingBox()])
      assert.ok(bar.y + bar.height <= box.y, `${surface}: the offline bar covers the comment being typed (bar ends at ${bar.y + bar.height}, the box starts at ${box.y})`)
      await shot('my-game-comment')
      for (const [path, testId] of SETTINGS) {
        await page.goto(`${server.url}${path}`, { waitUntil: 'load' })
        await shown(testId)
        // The app knows it is offline once its first reads fail.
        await shown('server-status-bar')
        const el = page.getByTestId(testId).filter({ visible: true }).first()
        assert.ok(await el.evaluate(n => n.disabled || n.getAttribute('aria-disabled') === 'true'), `${surface}: ${path} looks like it can still be changed offline (${testId})`)
        await el.scrollIntoViewIfNeeded()
        await shot(path.replace(/\W+/g, '-').slice(1))
      }
      await page.goto(`${server.url}/chat`, { waitUntil: 'load' })
      await page.getByTestId('chat-new').filter({ visible: true }).first().click()
      await page.getByPlaceholder('Search by name or username…').fill('ana')
      await shown('new-chat-needs-connection')
      await shot('new-chat')
      await page.goto(`${server.url}/search?q=zilker`, { waitUntil: 'load' })
      await shown('search-needs-connection')
      assert.equal(await page.getByTestId('search-error').count(), 0, `${surface}: Search says why, not just "Couldn't search"`)
      await shot('search')
      await page.goto(`${server.url}/host`, { waitUntil: 'load' })
      await shown('host-needs-connection')
      assert.ok(await page.getByTestId('host-needs-connection').isDisabled(), `${surface}: a game can't be published offline`)
      await page.getByTestId('host-needs-connection').scrollIntoViewIfNeeded()
      await shot('host')

      await page.goto(`${server.url}/event/${NOT_MINE}`, { waitUntil: 'load' })
      await shown('event-not-saved')
      await shot('not-saved')
      await page.getByTestId('event-not-saved').getByRole('button').click()
      await shown(`my-event-card-${MINE}`)
      await shot('saved-games')

      // Their tournament, at the venue.
      await page.goto(`${server.url}/tournament/${MY_TOURNAMENT}`, { waitUntil: 'load' })
      await shown('event-saved-chip')
      assert.match(await page.getByTestId('event-saved-chip').first().innerText(), /^Saved 2 h ago$/, `${surface}: the tournament says how old its copy is`)
      await page.getByText('Check-in opens at 8:30', { exact: false }).first().waitFor({ timeout: 10_000 })
      await shot('my-tournament')
      await page.getByTestId('tournament-tab-schedule').click()
      await shown('tournament-scores-saved')
      assert.equal(await page.getByText(/^Pool [AB] · Match \d+$/).count(), 12, `${surface}: every game is on the schedule`)
      assert.equal(await page.locator('[data-testid^="record-result-"], [data-testid="tournament-edit-button"]').count(), 0, `${surface}: nothing to change offline, although they host it`)
      await shot('my-tournament-schedule')
      await page.getByTestId('tournament-tab-results').click()
      await shown('standings-Pool A')
      await shot('my-tournament-results')
      await page.goto(`${server.url}/tournament/${OTHER_TOURNAMENT}`, { waitUntil: 'load' })
      await shown('tournament-not-saved')
      await shot('tournament-not-saved')
      await page.getByTestId('tournament-not-saved').getByRole('button').click()
      await shown(`tournament-row-${MY_TOURNAMENT}`)
      await page.goto(`${server.url}/leagues`, { waitUntil: 'load' })
      await shown('external-program-card')

      // Back outside, on their game.
      await page.goto(`${server.url}/`, { waitUntil: 'load' })
      await page.getByTestId(`my-event-card-${MINE}`).filter({ visible: true }).first().click()
      await shown('join-needs-connection')
      await page.unroute(SUPABASE, refuse)
      await page.evaluate(() => window.dispatchEvent(new Event('online')))
      // Reads wait for the token refresh, whose last retries are up to 13 s apart.
      // (This game has an unpaid spot in the fixtures, so its footer may say "Give up spot" for Leave.)
      await page.locator('[data-testid="leave-event"], [data-testid="give-up-spot"]').filter({ visible: true }).first().waitFor({ timeout: 45_000 })
      await page.getByTestId('server-status-bar').waitFor({ state: 'detached', timeout: 10_000 })
      assert.equal(await page.getByTestId('event-saved-chip').count(), 0, `${surface}: no "Saved" chip once online`)
      console.log(`  ${surface}: ok`)
    } catch (e) {
      failures.push(`${surface}: ${e instanceof Error ? e.message : e}`)
      await shot('failed')
    } finally {
      await context.close()
    }
  }
} finally {
  await browser?.close()
  await server.close()
}

if (failures.length) {
  console.error(`Offline: ${failures.length} failed\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('Offline: your games and tournaments open with no signal, nothing looks sendable, and everything is back when it returns.')
