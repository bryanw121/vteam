#!/usr/bin/env node
// Game times are the city's, not the phone's (#527). On Dec 5 2026 the mocked export opened in a
// browser set to Los Angeles showed a 7:00 PM Austin game as "Tonight · 5:00 PM", and in London as
// "Tomorrow · 1:00 AM" with Today down from 3 games to 1, while the share text said 7:00 PM. Every
// other browser check runs at America/Chicago, so none of them could see it.
//
// On the mocked export (`--dist dist-mock`), signed in, phone and desktop: open Events and a game
// page with the browser in America/Chicago, then in America/Los_Angeles and Europe/London, and
// fail when any card time, rail label, day section or the game page's time differs from Chicago's;
// the game page must add "<time> your time" exactly when the browser isn't on Chicago time.
// `--out <dir>` keeps a screenshot of each failure. Finds everything by testID.
import { mkdir } from 'node:fs/promises'
import { appendFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow, TIME_ZONE } from './fixtures/time.mjs'
import { IDS } from './fixtures/index.mjs'

const VIEWPORTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 860 } },
}
const ZONES = [TIME_ZONE, 'America/Los_Angeles', 'Europe/London']
const EVENT = IDS.event.tuesdayIndoor

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist'))
const seenIds = loadSeenIds(process.cwd())
const relationships = loadRelationships(process.cwd())
const now = defaultNow()
const problems = []
let browser

/** What the screens say about when games are, in DOM order. */
async function readTimes(page) {
  return page.evaluate(() => {
    const texts = sel => [...document.querySelectorAll(sel)].map(e => e.innerText.replace(/\s+/g, ' ').trim())
    return {
      cards: texts('[data-testid="event-card-time"], [data-testid="external-session-time"]'),
      rail: texts('[data-testid^="my-event-card-"]').map(t => t.split(' ').slice(0, 4).join(' ')),
      days: [...document.querySelectorAll('[data-testid^="feed-day-"]')].map(e => e.getAttribute('data-testid')).filter(id => /^feed-day-\d/.test(id)),
    }
  })
}

/**
 * The feed once it has stopped growing: late in a month the next month's games arrive after the first
 * cards, and a visit read between the two looked like a different set of times (Dec 22 2026).
 */
async function settledTimes(page) {
  let last = ''
  let steady = 0
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(400)
    const feed = await readTimes(page)
    const now = JSON.stringify(feed)
    steady = now === last ? steady + 1 : 0
    last = now
    if (steady >= 5) return feed
  }
  throw new Error('Events never stopped changing')
}

async function visit(viewport, zone) {
  const context = await browser.newContext({ ...VIEWPORTS[viewport], locale: 'en-US', timezoneId: zone, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await context.clock.install({ time: now.getTime() })
  const page = await context.newPage()
  await installSupabaseMock(page, { now, signedIn: true, seenIds, relationships })
  await page.goto(`${server.url}/`, { waitUntil: 'load' })
  await page.getByTestId('event-card-time').first().waitFor({ timeout: 20000 })
  const feed = await settledTimes(page)
  await page.goto(`${server.url}/event/${EVENT}`, { waitUntil: 'load' })
  const hero = page.getByTestId('event-hero-time').first()
  await hero.waitFor({ timeout: 20000 })
  const eventTime = (await hero.innerText()).replace(/\s+/g, ' ').trim()
  const yourTime = await page.getByTestId('event-your-time').first().isVisible().catch(() => false)
  return { feed, eventTime, yourTime, page, context }
}

function differences(base, got) {
  const out = []
  for (const key of ['cards', 'rail', 'days']) {
    const a = base.feed[key].join(' | ')
    const b = got.feed[key].join(' | ')
    if (a !== b) out.push(`${key} (${base.feed[key].length} vs ${got.feed[key].length}): Chicago "${a.slice(0, 160)}" vs "${b.slice(0, 160)}"`)
  }
  if (base.eventTime !== got.eventTime) out.push(`game page time: Chicago "${base.eventTime}" vs "${got.eventTime}"`)
  return out
}

try {
  browser = await launchChromium()
  for (const viewport of Object.keys(VIEWPORTS)) {
    let base = null
    for (const zone of ZONES) {
      const r = await visit(viewport, zone)
      const label = `${viewport}, browser in ${zone}`
      if (!r.feed.cards.length) problems.push(`${label}: no card times found (event-card-time)`)
      if (!base) {
        base = r
        if (r.yourTime) problems.push(`${label}: "your time" shown on the city's own clock (event-your-time)`)
      } else {
        for (const d of differences(base, r)) problems.push(`${label}: ${d}`)
        if (!r.yourTime) problems.push(`${label}: the game page doesn't add the viewer's own time (event-your-time)`)
      }
      if (out && problems.some(p => p.startsWith(label))) await r.page.screenshot({ path: `${out}/${viewport}-${zone.replace('/', '_')}.png` })
      await r.context.close()
    }
  }
} finally {
  await browser?.close()
  await server.close()
}

const summary = problems.length
  ? `### ❌ Game times follow the phone's clock (${problems.length})\n\n${problems.map(p => `- ${p}`).join('\n')}\n\nShow game times with utils/cityTime (cityTime, cityDate, cityParts, cityDateKey), not the device's zone (#527).\n`
  : `### Game times: the city's on every phone\n\nEvents and a game page read the same in ${ZONES.join(', ')}, on phone and desktop.\n`
console.log(summary)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n')
process.exit(problems.length ? 1 : 0)
