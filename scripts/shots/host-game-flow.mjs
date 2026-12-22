#!/usr/bin/env node
// Posting a game and a tournament (Dec 21 2026). Host > Open Play opened a form that couldn't be
// published and didn't say why; a Venmo game without an amount went out free; a game could be
// posted in the past, without a place, or a week short after the time changed; a tournament fee
// typed as 5.50 was published as $550; and 9 AM typed in Los Angeles was saved as 11 AM in Austin.
//
// On the mocked export (`--dist dist-mock`), phone and desktop, reading what the page sends:
//   1. New game, touching only the place and the time: Publish sends one Open Play game with them.
//   2. Each thing that stops a game: Publish sends nothing, and the reason is on screen at its field.
//   3. Post again from the Host menu publishes the last game on a new date. Repeat, then a later time: still five games, all at the new time.
//   4. Back asks before dropping a changed form, and leaves an untouched one at once.
//   5. New tournament, from a browser in Los Angeles: a past start and a deadline after the start
//      stop Continue; a 5.50 fee and a 9 AM start are sent as 5.5 and 9 AM in the city.
//   6. A guest joining a $12 game sees $12 on the sign-up page.
// `--out <dir>` keeps screenshots. Finds everything by testID or label.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock, MOCK_SUPABASE_URL } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow, TIME_ZONE } from './fixtures/time.mjs'
import { IDS } from './fixtures/index.mjs'

const VIEWPORTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 860 } },
}

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist'))
const now = defaultNow()
const failures = []
let browser

/** "2026-12-28", `days` after the fixtures' today, in the city. */
const dayFrom = days => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date(now.getTime() + days * 86_400_000))
/** "2026-12-28 19:00": an instant sent to the server, on the city's clock. */
const cityWall = iso => new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

async function scenario(name, surface, opts, run) {
  const label = `${surface}: ${name}`
  const context = await browser.newContext({ ...VIEWPORTS[surface], locale: 'en-US', timezoneId: opts.zone ?? TIME_ZONE, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await context.clock.install({ time: now.getTime() })
  const page = await context.newPage()
  const sent = []
  const pageErrors = []
  page.on('pageerror', e => pageErrors.push(e.message))
  try {
    const { db } = await installSupabaseMock(page, { now, signedIn: !opts.guest, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
    // Live's category for the types is `event_type` (the fixtures say `type`).
    for (const tag of db.rowsOf('tags')) if (tag.category === 'type') tag.category = 'event_type'
    const openPlay = db.rowsOf('tags').find(tag => tag.name === 'Open Play').id
    const answers = { save_event: a => a.p_dates.map(() => IDS.event.sundaySand), save_tournament: () => IDS.tournament.upcoming }
    await page.route(`${MOCK_SUPABASE_URL}/rest/v1/rpc/**`, route => {
      const fn = new URL(route.request().url()).pathname.split('/').pop()
      if (route.request().method() === 'OPTIONS' || !answers[fn]) return route.fallback()
      const body = route.request().postDataJSON()
      sent.push({ fn, body })
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(answers[fn](body)) })
    })
    const at = id => page.getByTestId(id).filter({ visible: true })
    const labelled = text => page.getByLabel(text, { exact: true }).filter({ visible: true })
    /** The message is drawn, and inside the window once the page has moved to it. */
    const seen = async (id, words) => {
      const node = at(id).first()
      await node.waitFor({ timeout: 10_000 })
      assert.match(await node.innerText(), words, `${id} says why`)
      await page.waitForFunction(testId => {
        const el = [...document.querySelectorAll(`[data-testid="${testId}"]`)].find(e => e.getClientRects().length > 0)
        const box = el?.getBoundingClientRect()
        return !!box && box.top >= 0 && box.bottom <= window.innerHeight
      }, id, { timeout: 5_000 }).catch(() => { throw new Error(`${id} is off screen`) })
    }
    await run({ page, at, labelled, seen, sent, openPlay })
    assert.deepEqual(pageErrors, [], 'page errors')
    if (out) await page.screenshot({ path: `${out}/${surface}-${name.replace(/\W+/g, '-')}.png` })
    console.log(`  ${label}: ok`)
  } catch (e) {
    failures.push(`${label}: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`)
    if (out) await page.screenshot({ path: `${out}/${surface}-${name.replace(/\W+/g, '-')}-failed.png` }).catch(() => {})
  } finally {
    await context.close()
  }
}

/** Events, then the form the Host menu's New game opens, so Back has somewhere to go. */
async function openHost({ page, at }) {
  await page.goto(`${server.url}/`, { waitUntil: 'load' })
  await at('create-menu-button').first().click()
  await at('create-menu-new-game').click()
  await at('host-submit').waitFor({ timeout: 20_000 })
  await page.waitForTimeout(600)
}
async function pickPlace({ at }) {
  await at('location-picker-trigger').first().click()
  await at('location-result-common-roots').click()
  await at('location-picker-input').waitFor({ state: 'detached', timeout: 10_000 })
}
/** Published: the game's own page, with the share sheet up. */
async function posted({ page, at }) {
  await page.waitForURL(/\/event\/[0-9a-f-]{36}/, { timeout: 10_000 })
  const sheet = at('bottom-sheet').first()
  await sheet.waitFor({ timeout: 10_000 })
  assert.match(await sheet.innerText(), /It's live/, 'the share sheet opens')
}
const settle = page => page.waitForTimeout(400)

try {
  browser = await launchChromium()
  for (const surface of Object.keys(VIEWPORTS)) {
    await scenario('a game with only a place and a time', surface, {}, async t => {
      await openHost(t)
      await pickPlace(t)
      await t.at('host-day-3').click()
      await t.at('host-time').fill('19:30')
      await t.at('host-submit').click()
      await posted(t)
      assert.equal(t.sent.length, 1, 'one save')
      const { p_event, p_dates, p_tag_ids, p_edit_id } = t.sent[0].body
      assert.equal(p_edit_id, null)
      assert.deepEqual(p_dates.map(cityWall), [`${dayFrom(3)} 19:30`])
      assert.deepEqual(p_tag_ids, [t.openPlay], 'it is an Open Play')
      assert.equal(p_event.title, 'Open Play at Roots', 'named by itself')
      assert.equal(p_event.location, 'Roots')
      assert.ok(p_event.latitude && p_event.longitude, 'the place has coordinates')
      assert.equal(p_event.price, null)
    })

    await scenario('what stops a game', surface, {}, async t => {
      const { page, at, labelled, seen, sent } = t
      const publish = () => at('host-submit').click()
      await openHost(t)
      assert.ok(await at('host-submit').isEnabled(), 'Publish can be pressed')
      await publish()
      await seen('host-location-error', /Pick a place/)
      await pickPlace(t)
      await at('host-location-error').waitFor({ state: 'detached', timeout: 5_000 })

      await at('event-pay-paid').click()
      for (const [mode, words] of [['venmo', /Add a price/], ['squarespace', /Pick what players buy/]]) {
        await at(`event-pay-${mode}`).click()
        await publish()
        await seen('host-price-error', words)
      }
      await at('event-pay-venmo').click()
      await at('event-price-input').fill('10-15')
      await publish()
      await seen('host-price-error', /one amount/)
      await at('event-pay-free').click()

      await at('host-day-other').fill(dayFrom(-20))
      await publish()
      await seen('host-date-error', /time has passed/)
      await at('host-day-other').fill(dayFrom(3))

      await at('host-more-options').click()
      await at('host-repeat-weekly').click()
      await labelled('Date').first().fill(dayFrom(1))
      await publish()
      await seen('host-repeat-error', /after the first game/)
      await labelled('Date').first().fill(dayFrom(900))
      await publish()
      await seen('host-repeat-error', /more than 52/)
      await settle(page)
      assert.deepEqual(sent, [], 'nothing was sent')
      await labelled('Date').first().fill(dayFrom(10))
      await publish()
      await posted(t)
      assert.equal(sent[0].body.p_dates.length, 2, 'sent once every reason is gone')
    })

    await scenario('Repeat keeps every game', surface, { zone: 'America/Los_Angeles' }, async t => {
      await openHost(t)
      await pickPlace(t)
      await t.at('host-time').fill('10:00')
      await t.at('host-day-other').fill(dayFrom(3))
      await t.at('host-more-options').click()
      await t.at('host-repeat-weekly').click()
      await t.at('host-time').fill('19:00')
      await t.at('host-submit').click()
      await posted(t)
      assert.deepEqual(t.sent[0].body.p_dates.map(cityWall), [3, 10, 17, 24, 31].map(d => `${dayFrom(d)} 19:00`))
    })

    await scenario('Post again', surface, {}, async t => {
      await t.page.goto(`${server.url}/`, { waitUntil: 'load' })
      await t.at('create-menu-button').first().click()
      await t.at('create-menu-post-again').click({ timeout: 10_000 })
      await t.at('host-submit').waitFor({ timeout: 20_000 })
      await t.page.waitForTimeout(600)
      assert.ok(await t.at('host-footer').count() === (surface === 'phone' ? 1 : 0), 'Publish is in the footer on a phone')
      const box = await t.at('host-submit').boundingBox()
      assert.ok(box && box.y + box.height <= t.page.viewportSize().height, 'Publish is on screen without scrolling')
      await t.at('host-submit').click()
      await posted(t)
      const { p_event, p_dates, p_edit_id } = t.sent[0].body
      assert.equal(p_edit_id, null, 'a new game')
      assert.ok(p_event.location && p_event.latitude, 'the same place')
      assert.ok(Date.parse(p_dates[0]) > now.getTime(), 'on a date still to come')
    })

    await scenario('leaving a game', surface, {}, async t => {
      const { page, at } = t
      await openHost(t)
      await at('host-back').click()
      await page.waitForURL(`${server.url}/`, { timeout: 10_000 })
      await openHost(t)
      await at('host-title-input').fill('Friday sixes')
      await at('host-back').click()
      await at('host-discard-cancel').click()
      assert.equal(await at('host-title-input').inputValue(), 'Friday sixes', 'Keep editing keeps it')
      await at('host-back').click()
      await at('host-discard-confirm').click()
      await page.waitForURL(`${server.url}/`, { timeout: 10_000 })
    })

    await scenario('a tournament', surface, { zone: 'America/Los_Angeles' }, async t => {
      const { page, at, labelled, seen, sent } = t
      // A wide window shows both steps at once: Publish does the checking there.
      const next = async () => { await at(await at('tournament-wizard-continue').count() ? 'tournament-wizard-continue' : 'tournament-publish').click(); await settle(page) }
      await page.goto(`${server.url}/tournament/create`, { waitUntil: 'load' })
      await at('tournament-publish').waitFor({ timeout: 20_000 })
      await next()
      await seen('tournament-title-error', /name/)
      await page.getByPlaceholder('e.g. Summer Slam 2026').fill('Spring Fours')
      await next()
      await seen('tournament-start-error', /Pick a day/)
      await at('tournament-day').fill(dayFrom(30))
      await next()
      await seen('tournament-start-error', /start time/)
      await at('tournament-time').fill('09:00')
      await at('tournament-day').fill(dayFrom(-20))
      await next()
      await seen('tournament-start-error', /time has passed/)
      await at('tournament-day').fill(dayFrom(30))
      const fee = at('tournament-price-input')
      await fee.click()
      await page.keyboard.type('5.50')
      assert.equal(await fee.inputValue(), '5.50')
      if (await at('tournament-wizard-continue').count()) await next()
      await at('tournament-line-closes').click()
      await labelled('Date').first().fill(dayFrom(40))
      await at('tournament-sheet-done').click()
      await at('tournament-publish').click()
      await seen('tournament-deadline-error', /Close sign-up before/)
      await at('tournament-line-closes').click()
      await at('date-picker-clear').click()
      await at('tournament-sheet-done').click()
      assert.deepEqual(sent, [], 'nothing sent before Publish')
      await at('tournament-publish').click()
      await page.waitForURL(/\/tournament\/[0-9a-f-]{36}$/, { timeout: 10_000 })
      const row = sent[0].body.p_tournament
      assert.equal(row.price, 5.5, 'the fee typed is the fee sent')
      assert.equal(cityWall(row.start_date), `${dayFrom(30)} 09:00`, '9 AM typed in Los Angeles is 9 AM in the city')
      assert.equal(row.registration_deadline, null, 'a cleared deadline is none')
    })

    await scenario('a guest joining a paid game', surface, { guest: true }, async t => {
      await t.page.goto(`${server.url}/event/${IDS.event.grassTriples}`, { waitUntil: 'load' })
      await t.at('join-event').click({ timeout: 20_000 })
      await t.at('join-context-details').waitFor({ timeout: 20_000 })
      assert.match(await t.at('join-context-details').innerText(), /· \$12 ·/, 'sign-up says the price')
    })
  }
} finally {
  await browser?.close()
  await server.close()
}

if (failures.length) {
  console.error(`Host a game: ${failures.length} failed\n  ${failures.join('\n  ')}`)
  process.exit(1)
}
console.log('Host a game: every check passed')
