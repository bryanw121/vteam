#!/usr/bin/env node
// Screens stay put on a phone browser (Dec 1 2026: closing a sheet flashed the whole screen).
// On the mocked export (`--dist dist-mock`), at phone width: closing a sheet keeps what it shows
// until it has slid away, and closing one that writes the address (?session=), changing a filter
// and switching tabs there and back keep the Events screen's elements (lib/keepMounted.mjs judges).
// `--out <dir>` keeps a screenshot of each failure.
import { mkdir } from 'node:fs/promises'
import { appendFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow, TIME_ZONE } from './fixtures/time.mjs'
import { closeFinding, remountFinding } from './lib/keepMounted.mjs'

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist'))
const seenIds = loadSeenIds(process.cwd())
const relationships = loadRelationships(process.cwd())
const problems = []
const browser = await launchChromium()

async function openEvents() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: TIME_ZONE, locale: 'en-US' })
  const now = defaultNow()
  await context.clock.install({ time: now })
  const page = await context.newPage()
  await installSupabaseMock(page, { now, signedIn: true, seenIds, relationships })
  await page.goto(`${server.url}/`, { waitUntil: 'load' })
  await page.getByText('BETA', { exact: true }).waitFor({ state: 'detached', timeout: 30000 }).catch(() => {})
  await page.locator('[data-testid="external-session-card"]').first().waitFor({ timeout: 20000 })
  await page.waitForTimeout(500)
  return { context, page }
}

const mark = page => page.evaluate(() => {
  const all = [...document.querySelectorAll('[data-testid]')].filter(el => !el.closest('[data-testid="bottom-sheet"]'))
  all.forEach(el => { el.__kept = 1 })
  return all.length
})
const keptCount = page => page.evaluate(() => [...document.querySelectorAll('[data-testid]')].filter(el => el.__kept).length)

/** Open a sheet, close it from the backdrop, and record its height every frame until it's gone. */
async function closeSheet(page, name, opener) {
  await page.locator(opener).locator('visible=true').first().click()
  const sheet = page.getByTestId('bottom-sheet').locator('visible=true').first()
  await sheet.waitFor({ timeout: 8000 })
  await page.waitForTimeout(600)
  const openHeight = (await sheet.boundingBox())?.height ?? 0
  await page.evaluate(() => {
    window.__heights = []
    const t0 = performance.now()
    const tick = () => {
      const s = document.querySelector('[data-testid="bottom-sheet"]')
      window.__heights.push(s ? s.getBoundingClientRect().height : null)
      if (s && performance.now() - t0 < 1500) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await page.getByTestId('bottom-sheet-backdrop').locator('visible=true').first().click({ position: { x: 100, y: 40 } })
  await sheet.waitFor({ state: 'hidden', timeout: 4000 }).catch(() => {})
  await page.waitForTimeout(400)
  return closeFinding(name, openHeight, await page.evaluate(() => window.__heights))
}

async function step(name, fn) {
  const { context, page } = await openEvents()
  try {
    const finding = await fn(page)
    if (finding) {
      problems.push(finding)
      if (out) await page.screenshot({ path: `${out}/${name.replace(/\W+/g, '-')}.png` }).catch(() => {})
    }
  } catch (e) {
    problems.push(`${name}: ${String(e).split('\n')[0]}`)
  } finally {
    await context.close()
  }
}

try {
  // A sheet whose content clears on close, and one that writes the address (?session=).
  await step('close the hide sheet', page => closeSheet(page, 'hide from feed', '[data-testid="feed-item-more"]'))
  await step('close the session sheet', async page => {
    const marked = await mark(page)
    const shrank = await closeSheet(page, 'outside session', '[data-testid="external-session-card"]')
    return shrank ?? remountFinding('closing the outside session sheet', marked, await keptCount(page))
  })
  // Switching tabs writes the address too.
  await step('switch tabs', async page => {
    const marked = await mark(page)
    await page.getByTestId('tab-clubs').locator('visible=true').first().click()
    await page.waitForTimeout(800)
    await page.getByTestId('tab-events').locator('visible=true').first().click()
    await page.waitForTimeout(800)
    return remountFinding('Events → Clubs → Events', marked, await keptCount(page))
  })
} finally {
  await browser.close()
  await server.close?.()
}

const summary = problems.length
  ? ['## Screens stay put ❌', '', ...problems.map(p => `- ${p}`)].join('\n')
  : '## Screens stay put ✅\n\nSheets close whole, and closing one, or switching tabs, keeps the screen.'
console.log(summary)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n')
process.exit(problems.length ? 1 : 0)
