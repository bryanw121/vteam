#!/usr/bin/env node
// The app's own Back returns to the screen the player came from (Nov 28 2026: on desktop, Back
// from every Settings page landed on Events). On the mocked export (`--dist dist-mock`), phone and
// desktop: open a screen, tap a child (every Profile menu row that opens a page, plus the cases in
// BACK_CASES), tap the app's Back (not the browser's: the stability check already covers that) and
// require the address to be the screen we started on, with `mark` visible. `--out <dir>` keeps a
// screenshot of each failure. Fails with one line per case that lands anywhere else.
import { mkdir } from 'node:fs/promises'
import { appendFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow, TIME_ZONE } from './fixtures/time.mjs'
import { IDS } from './fixtures/index.mjs'
import { BACK_CASES, PROFILE_MENU, backFinding } from './lib/back.mjs'

const VIEWPORTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 860 } },
}

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const server = await serveDist(resolve(args.dist || 'dist'))
const seenIds = loadSeenIds(process.cwd())
const relationships = loadRelationships(process.cwd())
const problems = []
let checked = 0
let browser

const path = page => new URL(page.url()).pathname

async function open(viewport) {
  const context = await browser.newContext({ ...VIEWPORTS[viewport], timezoneId: TIME_ZONE, locale: 'en-US', reducedMotion: 'reduce' })
  const now = defaultNow()
  await context.clock.install({ time: now })
  const page = await context.newPage()
  await installSupabaseMock(page, { now, signedIn: true, seenIds, relationships })
  return { context, page }
}

async function land(page, route) {
  await page.goto(`${server.url}${route}`, { waitUntil: 'load' })
  await page.getByText('BETA', { exact: true }).waitFor({ state: 'detached', timeout: 30000 }).catch(() => {})
}

/** One trip: land on `from`, open `child`, press the app's Back, report where it went. */
async function trip(viewport, c) {
  const { context, page } = await open(viewport)
  try {
    await land(page, c.from)
    const child = page.locator(c.child).locator('visible=true').first()
    if (!(await child.waitFor({ timeout: 15000 }).then(() => true, () => false))) return { skipped: `${c.name}: no ${c.child} on ${c.from}` }
    await child.scrollIntoViewIfNeeded().catch(() => {})
    await child.click()
    const fromPath = new URL(c.from, 'http://x').pathname
    await page.waitForURL(u => u.pathname !== fromPath, { timeout: 8000 }).catch(() => {})
    const opened = path(page)
    if (opened === fromPath) return { skipped: `${c.name}: ${c.child} didn't open a page` }
    await page.waitForTimeout(600)
    await page.getByRole('button', { name: /^(Back|Go back)\b/ }).locator('visible=true').first().click({ timeout: 10000 })
    await page.waitForURL(u => u.pathname !== opened, { timeout: 8000 }).catch(() => {})
    await page.waitForTimeout(600)
    const after = path(page)
    const markShown = await page.locator(c.mark).locator('visible=true').first().waitFor({ timeout: 8000 }).then(() => true, () => false)
    const finding = backFinding({ name: c.name, viewport, from: fromPath, opened, after, markShown })
    if (finding && out) await page.screenshot({ path: `${out}/${viewport}-${c.name.replace(/\W+/g, '-')}.png` }).catch(() => {})
    return { finding }
  } catch (e) {
    return { finding: `${c.name} (${viewport}): ${String(e).split('\n')[0]}` }
  } finally {
    await context.close()
  }
}

/** Every Profile menu row that opens a page of its own, read from the screen so a new row is checked too. */
async function profileCases(viewport) {
  const { context, page } = await open(viewport)
  try {
    await land(page, '/profile')
    await page.locator(PROFILE_MENU).locator('visible=true').first().waitFor({ timeout: 15000 })
    const ids = await page.locator(PROFILE_MENU).evaluateAll(els => els.filter(e => e.getClientRects().length).map(e => e.getAttribute('data-testid')))
    return [...new Set(ids)].map(id => ({ name: `profile → ${id}`, from: '/profile', child: `[data-testid="${id}"]`, mark: PROFILE_MENU }))
  } finally {
    await context.close()
  }
}

const skipped = []
try {
  browser = await launchChromium()
  for (const viewport of Object.keys(VIEWPORTS)) {
    const cases = [...await profileCases(viewport), ...BACK_CASES(IDS).filter(c => !c.viewports || c.viewports.includes(viewport))]
    for (const c of cases) {
      const r = await trip(viewport, c)
      if (r.skipped) { skipped.push(`${r.skipped} (${viewport})`); continue }
      checked++
      if (r.finding) problems.push(r.finding)
      console.log(`${r.finding ? 'FAIL' : 'ok'} ${viewport} ${c.name}${r.finding ? `: ${r.finding}` : ''}`)
    }
  }
} finally {
  await browser?.close()
  await server.close?.()
}

for (const s of skipped) console.log(`skipped ${s}`)
const summary = problems.length
  ? `### Back goes to the wrong screen\n\n${problems.map(p => `- ${p}`).join('\n')}\n`
  : `### Back: ${checked} trips land where they started\n`
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`)
console.log(summary)
if (!checked) { console.error('No Back trip ran: the screens or test ids changed.'); process.exit(1) }
process.exit(problems.length ? 1 : 0)
