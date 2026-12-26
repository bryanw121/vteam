#!/usr/bin/env node
// A screen that hides the tab bar keeps it hidden (#791). On Dec 26 2026 Edit profile hid the phone
// tab bar, but one window scroll at the top (a bounce, a field taking focus) brought it back over the
// form: the tab shell's scroll listener didn't know the screen had asked. Drives the real export
// (`--dist dist-mock`) on a phone: for every screen that holds the bar (`{ hold: true }` in app/ or
// components/, each listed in HELD below, so a new one can't be missed), open it, then scroll at the
// top, down 200 px and up 100 px, and check the bar is off screen after each; closing the screen
// brings it back. `--out <dir>` keeps a screenshot of a failure.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { launchChromium, parseArgs, VIEWPORTS } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow, TIME_ZONE } from './fixtures/time.mjs'

/** Every source file that holds the bar hidden, with the page that shows it and how to close it. */
export const HELD = {
  'app/(app)/(tabs)/(main)/profile/index.tsx': { route: '/profile?edit=1', ready: 'First Name', close: { label: 'Close editor' } },
}

/** Source files that call `setTabBarHidden(…, { hold: true })`. */
export function holdingFiles(root) {
  const walk = dir => readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return walk(path)
    return /\.tsx?$/.test(name) && /hold:\s*true/.test(readFileSync(path, 'utf8')) ? [relative(root, path).split('\\').join('/')] : []
  })
  return ['app', 'components'].flatMap(d => walk(join(root, d))).sort()
}

/** The tab bar's top edge (its Events tab), or null when it isn't drawn. */
const barTop = page => page.evaluate(() => {
  const tab = document.querySelector('[data-testid="tab-events"]')
  return tab ? Math.round(tab.getBoundingClientRect().top) : null
})
const offScreen = async page => { const top = await barTop(page); return top === null || top >= (await page.evaluate(() => innerHeight)) }

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const out = args.out ? resolve(args.out) : null
  if (out) await mkdir(out, { recursive: true })
  const missing = holdingFiles(process.cwd()).filter(f => !(f in HELD))
  assert.deepEqual(missing, [], 'every screen that holds the tab bar is listed in HELD (held-bar-flow.mjs)')

  const server = await serveDist(resolve(args.dist || 'dist'))
  const browser = await launchChromium()
  const failures = []
  try {
    for (const [file, screen] of Object.entries(HELD)) {
      const context = await browser.newContext({ ...VIEWPORTS.mobile, timezoneId: TIME_ZONE })
      const page = await context.newPage()
      try {
        await installSupabaseMock(page, { now: defaultNow(), signedIn: true, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
        await page.goto(server.url + screen.route, { waitUntil: 'load' })
        await page.getByText(screen.ready, { exact: false }).first().waitFor({ timeout: 60_000 })
        await page.waitForFunction(() => !document.querySelector('.vt-splash'))
        await page.waitForTimeout(800)
        assert.ok(await offScreen(page), 'the bar is hidden once the screen is open')
        const steps = [
          ['a scroll event at the top', () => window.dispatchEvent(new Event('scroll'))],
          ['scrolling down 200 px', () => window.scrollBy(0, 200)],
          ['scrolling up 100 px', () => window.scrollBy(0, -100)],
          ['scrolling back to the top', () => window.scrollTo(0, 0)],
        ]
        for (const [what, step] of steps) {
          await page.evaluate(step)
          await page.waitForTimeout(500)
          assert.ok(await offScreen(page), `the bar stays hidden after ${what} (top ${await barTop(page)})`)
        }
        await page.getByLabel(screen.close.label).first().click()
        await page.waitForTimeout(600)
        assert.ok(!(await offScreen(page)), 'closing the screen brings the bar back')
        console.log(`ok ${file}`)
      } catch (e) {
        failures.push(`${file}: ${e.message.split('\n')[0]}`)
        if (out) await page.screenshot({ path: join(out, `${file.replace(/\W+/g, '-')}.png`) }).catch(() => {})
      } finally {
        await context.close()
      }
    }
  } finally {
    await browser.close()
    await server.close()
  }
  if (failures.length) {
    console.error(`Held tab bar: ${failures.length} problem(s)\n- ${failures.join('\n- ')}`)
    process.exit(1)
  }
  console.log('Held tab bar: every screen that hides it keeps it hidden')
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) await main()
