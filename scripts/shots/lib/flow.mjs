// What a browser flow needs to open pages on the mocked export: one browser, one page per case
// with the mock's data, clock and time zone, and a list of what went wrong.
import { mkdir } from 'node:fs/promises'
import { appendFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchChromium, parseArgs } from '../capture.mjs'
import { serveDist } from './server.mjs'
import { installSupabaseMock } from './supabaseMock.mjs'
import { loadRelationships, loadSeenIds } from './schema.mjs'
import { defaultNow, TIME_ZONE } from '../fixtures/time.mjs'

export async function startFlow(argv = process.argv.slice(2)) {
  const args = parseArgs(argv)
  const out = args.out ? resolve(args.out) : null
  if (out) await mkdir(out, { recursive: true })
  const server = await serveDist(resolve(args.dist || 'dist'))
  const seenIds = loadSeenIds(process.cwd())
  const relationships = loadRelationships(process.cwd())
  const browser = await launchChromium()
  const problems = []
  let checked = 0

  /** Runs one case on its own page. A thrown error is that case's problem, not the end of the run. */
  async function check(name, viewport, run, { touch = false, signedIn = true, before } = {}) {
    const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, timezoneId: TIME_ZONE, locale: 'en-US', reducedMotion: 'reduce' })
    const now = defaultNow()
    await context.clock.install({ time: now })
    const page = await context.newPage()
    page.setDefaultTimeout(10_000)
    const found = []
    page.on('pageerror', e => found.push(`page error: ${e.message}`))
    try {
      const mock = await installSupabaseMock(page, { now, signedIn, seenIds, relationships })
      await before?.(page, mock)
      await run(page, problem => found.push(problem))
    } catch (e) {
      found.push(String(e.message ?? e).split('\n').slice(0, 2).join(' '))
    }
    checked++
    if (found.length && out) await page.screenshot({ path: `${out}/${name.replace(/\W+/g, '-')}.png` }).catch(() => {})
    await context.close()
    problems.push(...found.map(f => `${name}: ${f}`))
    console.log(found.length ? found.map(f => `FAIL ${name}: ${f}`).join('\n') : `ok   ${name}`)
  }

  async function finish(title) {
    await browser.close()
    await server.close?.()
    const summary = problems.length ? `### ${title}: ${problems.length} problem(s)\n\n${problems.map(p => `- ${p}`).join('\n')}\n` : `### ${title}: ${checked} checks pass\n`
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`)
    console.log(summary)
    process.exit(problems.length || !checked ? 1 : 0)
  }
  return { url: server.url, only: args.only, check, finish }
}

export const shownById = (page, id) => page.getByTestId(id).filter({ visible: true })
export const addressOf = page => { const u = new URL(page.url()); return u.pathname + u.search }
