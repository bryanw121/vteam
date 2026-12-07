#!/usr/bin/env node
// Events on every iPhone screen size (`--dist dist-mock`), at Default and Extra large text, light and
// dark: a screenshot of each (`--out <dir>`), and a check that the top of the screen fits. The header,
// the pill row and the day strip must not run past the screen's right edge, and no day in the strip
// may be cut off or squeezed below the narrowest the strip allows. Fails with one line per problem.
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from './capture.mjs'
import { serveDist } from './lib/server.mjs'
import { installSupabaseMock } from './lib/supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './lib/schema.mjs'
import { defaultNow } from './fixtures/time.mjs'
import { IPHONES, topProblems } from './lib/iphoneSizes.mjs'

const TEXT_SIZE_KEY = 'vteam.textSize'
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'

const args = parseArgs(process.argv.slice(2))
const out = args.out ? resolve(args.out) : null
if (out) await mkdir(out, { recursive: true })
const textSizes = args['text-sizes'] ? String(args['text-sizes']).split(',') : ['default', 'xlarge']
const schemes = args.schemes ? String(args.schemes).split(',') : ['light', 'dark']
const server = await serveDist(resolve(args.dist || 'dist'))
const problems = []
let browser
try {
  browser = await launchChromium()
  for (const phone of IPHONES) {
    for (const textSize of textSizes) {
      for (const scheme of schemes) {
        const label = `${phone.name}, ${textSize} text, ${scheme}`
        const context = await browser.newContext({
          viewport: { width: phone.width, height: phone.height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
          userAgent: SAFARI, colorScheme: scheme, timezoneId: 'America/Chicago', reducedMotion: 'reduce', serviceWorkers: 'block',
        })
        const now = defaultNow()
        await context.clock.install({ time: now })
        const page = await context.newPage()
        try {
          await installSupabaseMock(page, { now, signedIn: false, seenIds: loadSeenIds(process.cwd()), relationships: loadRelationships(process.cwd()) })
          await page.addInitScript(([k, v]) => { try { localStorage.setItem(k, v) } catch {} }, [TEXT_SIZE_KEY, textSize])
          await page.goto(`${server.url}/`, { waitUntil: 'load' })
          await page.getByText('BETA', { exact: true }).waitFor({ state: 'detached', timeout: 30000 }).catch(() => {})
          await page.getByTestId('upcoming-days-strip').first().waitFor({ timeout: 15000 }).catch(() => {})
          await page.waitForTimeout(800)
          const measured = await page.evaluate(() => {
            const box = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width } }
            const q = id => document.querySelector(`[data-testid="${id}"]`)
            const strip = q('upcoming-days-strip')
            const days = strip ? [...strip.querySelectorAll('[data-testid^="strip-day-"]')].map(d => ({
              id: d.getAttribute('data-testid'),
              ...box(d),
              clipped: [...d.querySelectorAll('div')].some(t => t.childElementCount === 0 && t.scrollWidth > t.clientWidth + 1),
            })) : []
            return {
              viewport: window.innerWidth,
              pageWidth: document.documentElement.scrollWidth,
              pills: ['day-pill', 'feed-filter-button'].map(id => ({ id, ...box(q(id)) })),
              strip: box(strip),
              days,
            }
          })
          problems.push(...topProblems(label, measured))
          if (out) await page.screenshot({ path: `${out}/${phone.name.replace(/\W+/g, '-')}-${textSize}-${scheme}.png` })
          console.log(`${topProblems(label, measured).length ? 'FAIL' : 'ok'} ${label}`)
        } catch (e) {
          problems.push(`${label}: ${e.message.split('\n')[0]}`)
        } finally {
          await context.close()
        }
      }
    }
  }
} finally {
  await browser?.close()
  await server.close?.()
}
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.map(p => `  - ${p}`).join('\n')}`)
  process.exit(1)
}
process.exit(0)
