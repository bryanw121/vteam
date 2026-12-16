#!/usr/bin/env node
// Settings you saved never vanish (#729). On Dec 16 2026 hiding a game made the saved Events filters
// disappear, and the next filter saved deleted them on the server. Drives the real export
// (`--dist dist-mock`) on a phone: (1) two saved filters, hide a game, save a third, reload: all three;
// (2) a player with no settings row saves two filters: both; (3) a game hidden before the settings
// have loaded keeps what was hidden earlier. `--out <dir>` keeps a screenshot of a failure.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { launchChromium, parseArgs, VIEWPORTS } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow, TIME_ZONE } from './fixtures/time.mjs'

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist'))
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
const SETTINGS = /\/rest\/v1\/user_settings\b/
const failures = []
let browser

async function open(browser, onRead) {
  const context = await browser.newContext({ ...VIEWPORTS.mobile, timezoneId: TIME_ZONE })
  const page = await context.newPage()
  const sent = []
  page.on('request', r => { if (SETTINGS.test(r.url()) && r.method() === 'POST') sent.push(JSON.parse(r.postData())) })
  await installSupabaseMock(page, { now: defaultNow(), signedIn: true, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
  if (onRead) await page.route(SETTINGS, route => (route.request().method() === 'GET' ? onRead(route, sent) : route.fallback()))
  await page.goto(`${server.url}/`, { waitUntil: 'load' })
  await page.getByTestId('feed-item-more').first().waitFor({ timeout: 60_000 })
  await page.waitForFunction(() => !document.querySelector('.vt-splash'))
  return { context, page, sent }
}

const CHIPS = '[data-testid="saved-filters-row"] [role="button"]:not([data-testid="saved-filter-clear"])'
const chips = page => page.locator(CHIPS).allInnerTexts().then(t => t.map(x => x.replace(/[^\w ]/g, '').trim()))
const lastSent = (sent, column) => sent.filter(s => column in s).at(-1)?.[column]

async function hideFirst(page) {
  await page.getByTestId('feed-item-more').first().click()
  await page.locator('[data-testid^="hide-option-"]').first().click()
}

async function saveFilter(page, surface, count) {
  await page.getByTestId('feed-filter-button').click()
  await page.getByTestId(`surface-${surface}`).click()
  await page.getByTestId('feed-filter-save').click()
  await page.getByTestId('saved-filter-save').click()
  await page.waitForFunction(([sel, n]) => document.querySelectorAll(sel).length >= n, [CHIPS, count], { timeout: 5000 })
    .catch(() => { /* the assertion below says what is missing */ })
}

const CASES = {
  'hide a game, then save a filter': async () => {
    const t = await open(browser)
    await t.page.getByTestId('saved-filters-row').waitFor()
    const before = await chips(t.page)
    assert.equal(before.length, 2, 'the fixture player has two saved filters')
    await hideFirst(t.page)
    await t.page.waitForTimeout(600)
    assert.deepEqual(await chips(t.page), before, 'hiding a game leaves the saved filters')
    await saveFilter(t.page, 'grass', 3)
    assert.equal(lastSent(t.sent, 'saved_feed_filters')?.length, 3, 'saving a third filter sends all three')
    await t.page.reload({ waitUntil: 'load' })
    await t.page.getByTestId('saved-filters-row').waitFor()
    assert.equal((await chips(t.page)).length, 3, 'all three are there after a reload')
    return t
  },
  'no settings row yet': async () => {
    const t = await open(browser, route => route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: '[]' }))
    await saveFilter(t.page, 'grass', 1)
    assert.equal((await chips(t.page)).length, 1, 'the first saved filter shows at once')
    await saveFilter(t.page, 'sand', 2)
    assert.equal(lastSent(t.sent, 'saved_feed_filters')?.length, 2, 'the second one keeps the first')
    return t
  },
  'hide before the settings have loaded': async () => {
    const t = await open(browser, async route => { await new Promise(r => setTimeout(r, 6000)); await route.fallback() })
    await hideFirst(t.page)
    const until = Date.now() + 12_000
    while (!t.sent.some(s => 'hidden_feed' in s) && Date.now() < until) await t.page.waitForTimeout(200)
    assert.equal(lastSent(t.sent, 'hidden_feed')?.length, 4, 'the three things hidden earlier are kept')
    return t
  },
}

try {
  browser = await launchChromium()
  for (const [name, run] of Object.entries(CASES)) {
    try {
      const { context } = await run()
      await context.close()
      console.log(`ok ${name}`)
    } catch (e) {
      failures.push(`${name}: ${e.message.split('\n')[0]}`)
      const page = browser.contexts().at(-1)?.pages()[0]
      if (out && page) await page.screenshot({ path: `${out}/${name.replace(/\W+/g, '-')}.png` }).catch(() => {})
      for (const c of browser.contexts()) await c.close()
    }
  }
} finally {
  await browser?.close()
  server.close()
}
if (failures.length) {
  console.error(`Settings kept: ${failures.length} problem(s)\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('Settings kept: every change leaves the others')
