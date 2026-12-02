#!/usr/bin/env node
// Sheets look right on each surface (Nov 2026: on desktop the sign-up sheet sat at the bottom of
// the window with nothing behind it). On the mocked export (`--dist dist-mock`): open each sheet in
// SHEET_CASES on desktop and on a phone; desktop must show a centred dialog over a dimmed
// backdrop with a Close button, a phone a sheet resting on the bottom edge (lib/sheets.mjs judges)
// that closes when its grab bar is dragged down.
// `--out <dir>` keeps a screenshot of each failure. Fails with one line per sheet that's wrong.
import { mkdir } from 'node:fs/promises'
import { appendFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow, TIME_ZONE } from './fixtures/time.mjs'
import { SHEET_CASES, sheetFinding } from './lib/sheets.mjs'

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

/** Drag the sheet's grab bar down with a finger-like pointer; null when the sheet closed. */
async function dragFinding(page, name) {
  const grabber = page.getByTestId('bottom-sheet-grabber').locator('visible=true').first()
  const g = await grabber.boundingBox().catch(() => null)
  if (!g) return `${name} (phone): no grab bar to drag (bottom-sheet-grabber)`
  const x = g.x + g.width / 2
  const y = g.y + Math.min(g.height / 2, 20)
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(x, y + i * 25)
  await page.mouse.up()
  const closed = await page.getByTestId('bottom-sheet').locator('visible=true').first()
    .waitFor({ state: 'hidden', timeout: 4000 }).then(() => true, () => false)
  return closed ? null : `${name} (phone): dragging the grab bar down didn't close the sheet`
}

async function check(viewport, c) {
  const context = await browser.newContext({ ...VIEWPORTS[viewport], timezoneId: TIME_ZONE, locale: 'en-US', reducedMotion: 'reduce' })
  const now = defaultNow()
  await context.clock.install({ time: now })
  const page = await context.newPage()
  try {
    await installSupabaseMock(page, { now, signedIn: true, seenIds, relationships })
    await page.goto(`${server.url}${c.path}`, { waitUntil: 'load' })
    await page.getByText('BETA', { exact: true }).waitFor({ state: 'detached', timeout: 30000 }).catch(() => {})
    const opener = page.locator(c.open).locator('visible=true').first()
    if (!(await opener.waitFor({ timeout: 15000 }).then(() => true, () => false))) return `${c.name} (${viewport}): nothing to open it (${c.open})`
    await opener.click()
    const sheet = page.getByTestId('bottom-sheet').locator('visible=true').first()
    if (!(await sheet.waitFor({ timeout: 8000 }).then(() => true, () => false))) return `${c.name} (${viewport}): the sheet didn't open`
    await page.waitForTimeout(500)
    const box = await sheet.boundingBox()
    const backdrop = await page.getByTestId('bottom-sheet-backdrop').locator('visible=true').first()
      .evaluate(el => getComputedStyle(el).backgroundColor).catch(() => null)
    const close = await page.getByTestId('bottom-sheet-close').locator('visible=true').count()
    let finding = sheetFinding({ name: c.name, viewport, box, window: VIEWPORTS[viewport].viewport, backdrop, close })
    // Phones: dragging the grab bar down closes the sheet (Nov 30 2026: the bar did nothing).
    if (!finding && viewport === 'phone') finding = await dragFinding(page, c.name)
    if (finding && out) await page.screenshot({ path: `${out}/${viewport}-${c.name.replace(/\W+/g, '-')}.png` }).catch(() => {})
    return finding
  } catch (e) {
    return `${c.name} (${viewport}): ${String(e).split('\n')[0]}`
  } finally {
    await context.close()
  }
}

try {
  browser = await launchChromium()
  for (const viewport of Object.keys(VIEWPORTS)) {
    for (const c of SHEET_CASES) {
      const finding = await check(viewport, c)
      checked++
      if (finding) problems.push(finding)
      console.log(`${finding ? 'FAIL' : 'ok'} ${viewport} ${c.name}${finding ? `: ${finding}` : ''}`)
    }
  }
} finally {
  await browser?.close()
  await server.close?.()
}

const summary = problems.length
  ? `### Sheets drawn wrong\n\n${problems.map(p => `- ${p}`).join('\n')}\n`
  : `### Sheets: ${checked} open the right way on phone and desktop\n`
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`)
console.log(summary)
process.exit(problems.length ? 1 : 0)
