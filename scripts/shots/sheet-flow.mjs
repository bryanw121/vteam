#!/usr/bin/env node
// Sheets look right on each surface (Nov 2026: on desktop the sign-up sheet sat at the bottom of
// the window with nothing behind it). On the mocked export (`--dist dist-mock`): open each sheet in
// SHEET_CASES on desktop and on a phone; desktop must show a centred dialog over a dimmed
// backdrop with a Close button, a phone a sheet resting on the bottom edge (lib/sheets.mjs judges)
// that closes when its grab bar is dragged down.
// Then FIT_CASES, the tall ones, on two phones at Default and Largest text: none may run off the top
// (Dec 21 2026). `--only <name>` runs one of them alone.
// `--out <dir>` keeps a screenshot of each failure. Fails with one line per sheet that's wrong.
import { mkdir } from 'node:fs/promises'
import { appendFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow, TIME_ZONE } from './fixtures/time.mjs'
import { IDS } from './fixtures/index.mjs'
import { FIT_CASES, FIT_PHONES, FIT_SIZES, SHEET_CASES, sheetFinding, sheetFitFinding } from './lib/sheets.mjs'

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

/** Open a tall sheet on a phone at a text size; it must fit, scroll to its last control, and still drag closed. */
async function checkFit(c, viewport, size) {
  const label = `${c.name} (${viewport.width}x${viewport.height}, ${size})`
  const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true, timezoneId: TIME_ZONE, locale: 'en-US', reducedMotion: 'reduce' })
  const now = defaultNow()
  await context.clock.install({ time: now })
  const page = await context.newPage()
  try {
    await page.addInitScript(s => { try { localStorage.setItem('vteam.textSize', s) } catch { /* private mode */ } }, size)
    await installSupabaseMock(page, { now, signedIn: true, seenIds, relationships })
    const path = c.path.replace(/\{(\w+)\}/g, (_, k) => k === 'club' ? IDS.club.eastside : IDS.event[k])
    await page.goto(`${server.url}${path}`, { waitUntil: 'load' })
    await page.getByText('BETA', { exact: true }).waitFor({ state: 'detached', timeout: 30000 }).catch(() => {})
    const find = t => page.getByTestId(t).locator('visible=true').first()
    for (const [i, t] of c.taps.entries()) {
      const el = find(t)
      if (!(await el.waitFor({ timeout: 20000 }).then(() => true, () => false))) return `${label}: nothing to tap (${t})`
      const times = i === c.taps.length - 1 ? c.times ?? 1 : 1
      // The page settles before a sheet opens; inside one, a control off the screen is still pressed.
      if (i === 0) { await page.waitForTimeout(800); await el.click() }
      else for (let n = 0; n < times; n++) { await el.evaluate(node => node.click()); await page.waitForTimeout(80) }
    }
    const sheet = page.getByTestId('bottom-sheet').locator('visible=true').first()
    if (!(await sheet.waitFor({ timeout: 8000 }).then(() => true, () => false))) return `${label}: the sheet didn't open`
    // Measured once it has risen and stopped: on a busy machine it starts late, and waits 48 px low.
    let box = await sheet.boundingBox()
    for (let i = 0; i < 20; i++) {
      await page.waitForTimeout(250)
      const now = await sheet.boundingBox()
      const still = !!box && !!now && box.y === now.y && box.height === now.height && now.y + now.height <= viewport.height + 2
      box = now
      if (still) break
    }
    const grabber = await page.getByTestId('bottom-sheet-grabber').locator('visible=true').first().boundingBox().catch(() => null)
    // A first line pulled up over the scroller's edge is cut in half before anyone scrolls.
    const cutLine = await sheet.getByTestId('bottom-sheet-body').first().evaluate(el => {
      const top = el.getBoundingClientRect().top
      const line = [...el.querySelectorAll('*')].find(n => !n.children.length && n.textContent.trim() && n.getBoundingClientRect().height && n.getBoundingClientRect().top < top - 1)
      return line ? line.textContent.trim().slice(0, 40) : null
    }).catch(() => null)
    const controls = sheet.locator('button, [role="button"], [role="switch"], [role="radio"], input, textarea').locator('visible=true')
    const lastControl = controls.nth((await controls.count()) - 1)
    await lastControl.evaluate(el => el.scrollIntoView({ block: 'nearest' })).catch(() => {})
    await page.waitForTimeout(100)
    let finding = sheetFitFinding({ name: label, box, grabber, cutLine, last: await lastControl.boundingBox().catch(() => null), window: viewport })
    if (!finding) finding = await dragFinding(page, label)
    if (finding && out) await page.screenshot({ path: `${out}/fit-${label.replace(/\W+/g, '-')}.png` }).catch(() => {})
    return finding
  } catch (e) {
    return `${label}: ${String(e).split('\n')[0]}`
  } finally {
    await context.close()
  }
}

try {
  browser = await launchChromium()
  for (const viewport of Object.keys(VIEWPORTS)) {
    for (const c of args.only ? [] : SHEET_CASES) {
      const finding = await check(viewport, c)
      checked++
      if (finding) problems.push(finding)
      console.log(`${finding ? 'FAIL' : 'ok'} ${viewport} ${c.name}${finding ? `: ${finding}` : ''}`)
    }
  }
  for (const viewport of FIT_PHONES) {
    for (const size of FIT_SIZES) {
      for (const c of FIT_CASES.filter(x => !args.only || x.name === args.only)) {
        const finding = await checkFit(c, viewport, size)
        checked++
        if (finding) problems.push(finding)
        console.log(finding ? `FAIL ${finding}` : `ok ${c.name} fits ${viewport.width}x${viewport.height} at ${size}`)
      }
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
