// Real Chrome for Android (emulator or device over ADB) pull-to-refresh check, #35.
// The swipe goes through Android's input system (`adb shell input swipe`), not
// synthetic DOM events, so Chrome's own scrolling and overscroll handling run.
//
//   adb reverse tcp:8081 tcp:8081 && node e2e/mobile/android-pull.mjs
//
// Ends with `OUTCOME pass | app | environment` (#424): a failed check is the app;
// a phone or browser that never got going, or a swipe that never reached the page,
// is the environment, which the workflow retries once on a fresh emulator.
// Screenshots go to test-results/mobile/.
import { _android as android } from '@playwright/test'
import { EnvironmentError, MIN_TOUCH_MOVES, isEnvironmentMessage, PULL_TRAVEL_CSS, classifyMobileRun, countFeedReads, swipePoints } from './outcome.mjs'
import { OUT, createReport } from './report.mjs'

const BASE = process.env.E2E_BASE_URL || 'http://localhost:8081'
const report = createReport('android')

async function waitFor(fn, ms) {
  const end = Date.now() + ms
  while (Date.now() < end) { if (await fn()) return true; await new Promise(r => setTimeout(r, 250)) }
  return false
}

let device, context, page
try {
  try {
    ;[device] = await android.devices()
    if (!device) throw new EnvironmentError('no Android device/emulator visible to adb')
    console.log(`device ${device.model()} (${device.serial()})`)
    context = await device.launchBrowser()
    // context.newPage() is unreliable on Android (Playwright's support is experimental);
    // drive the tab Chrome opens on launch instead.
    page = context.pages()[0] ?? await context.waitForEvent('page')
    await page.goto(`${BASE}/`)
    await page.getByTestId('feed-filter-button').first().waitFor({ timeout: 90_000 })
  } catch (e) {
    throw e instanceof EnvironmentError ? e : new EnvironmentError(`the browser never showed the feed: ${e.message.split('\n')[0]}`)
  }

  const [, w, h] = (await device.shell('wm size')).toString().match(/(\d+)x(\d+)/).map(Number)
  const dpr = await page.evaluate(() => window.devicePixelRatio)
  // Swipe in the left gutter (page padding), away from cards and links: a short
  // swipe that lands on a link can register as a tap and open another tab.
  const GUTTER_X = Math.round(w * 0.025)
  // `adb shell input swipe` injects at the OS input layer (device pixels). Playwright's
  // device.input.swipe (its experimental driver APK) stopped delivering touches
  // after a few swipes on the CI emulator, so it isn't used.
  const rawSwipe = async (startFrac, cssPx) => {
    const { from, to } = swipePoints(h, startFrac, cssPx, dpr)
    await device.shell(`input swipe ${GUTTER_X} ${from} ${GUTTER_X} ${to} 400`)
  }
  const feedReads = () => page.evaluate(() => performance.getEntriesByType('resource').map(e => e.name)).then(countFeedReads)
  /** Until no new request has started for 2 s: a baseline taken mid-load counts a late read as a refetch. */
  const quiet = async () => {
    let last = -1
    for (let i = 0; i < 40; i++) {
      const n = await page.evaluate(() => performance.getEntriesByType('resource').length)
      if (n === last) return
      last = n
      await new Promise(r => setTimeout(r, 2000))
    }
  }
  /** One swipe, checked to have reached the page (#424); once more if it didn't, then it's the environment. */
  const swipeDown = async (startFrac, cssPx, label) => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      await page.evaluate(() => { window.__tm = { moves: 0, prevented: 0, cancelable: 0 } })
      await rawSwipe(startFrac, cssPx)
      await new Promise(r => setTimeout(r, 400))
      const tm = await page.evaluate(() => window.__tm)
      report.note(`${label} (${cssPx} CSS px, try ${attempt}): touchmove ${JSON.stringify(tm)}`)
      if (tm.moves >= MIN_TOUCH_MOVES) return
    }
    throw new EnvironmentError(`swipe never reached the page (${label})`)
  }

  await page.evaluate(() => {
    window.__noReload = true
    window.__tm = { moves: 0, prevented: 0, cancelable: 0 }
    window.addEventListener('touchmove', e => {
      window.__tm.moves++
      if (e.cancelable) window.__tm.cancelable++
      if (e.defaultPrevented) window.__tm.prevented++
    }, { passive: true, capture: true })
  })

  // 1. Pull at the top: refetches the feed, and Chrome's own pull-to-refresh doesn't reload the page.
  await quiet()
  let before = await feedReads()
  await swipeDown(0.35, PULL_TRAVEL_CSS.long, 'pull at top')
  report.check(await waitFor(async () => (await feedReads()) > before, 15_000), 'pull at top refetches the feed')
  report.check(await page.evaluate(() => window.__noReload === true), "Chrome's native pull-to-refresh did not reload the page")
  await page.screenshot({ path: `${OUT}/android-after-pull.png` })

  // 2. Short pull: no refetch.
  await quiet()
  before = await feedReads()
  await swipeDown(0.35, PULL_TRAVEL_CSS.short, 'short pull')
  await new Promise(r => setTimeout(r, 2500))
  report.check((await feedReads()) === before, 'short pull below the threshold does not refetch')

  // 3. Mid-scroll: scrolls, never refreshes.
  await page.evaluate(() => { document.body.style.minHeight = '6000px'; window.scrollTo(0, 800) })
  await new Promise(r => setTimeout(r, 500))
  await quiet()
  const yBefore = await page.evaluate(() => window.scrollY)
  before = await feedReads()
  await swipeDown(0.35, PULL_TRAVEL_CSS.long, 'pull mid-scroll')
  await new Promise(r => setTimeout(r, 2500))
  const yAfter = await page.evaluate(() => window.scrollY)
  report.note(`mid-scroll: scrollY ${yBefore} -> ${yAfter}`)
  report.check(yBefore > 0, 'the page was scrolled before the mid-scroll pull')
  report.check((await feedReads()) === before, 'pull mid-scroll does not refetch')
  report.check(yAfter < yBefore, 'pull mid-scroll scrolled the page up instead')
} catch (e) {
  const msg = e.message.split('\n')[0]
  // A thrown error is the environment when it is one (or reads like a browser that went away),
  // else the run itself broke: that counts as a failed check, never retried.
  if (e instanceof EnvironmentError || isEnvironmentMessage(msg)) report.note(`environment: ${msg}`)
  else report.check(false, `the run finished (${msg})`)
} finally {
  // The whole device screen, so a dialog, infobar or stray tab is visible too.
  await device?.screenshot({ path: `${OUT}/android-final-device.png` }).catch(err => console.log(`device screenshot failed: ${err.message}`))
  if (context) console.log(`pages open: ${context.pages().length}; url: ${page?.url()}`)
  await context?.close().catch(() => {})
  await device?.close().catch(() => {})
}
report.finish(classifyMobileRun([
  ...report.checks.map(c => `${c.ok ? 'PASS' : 'FAIL'} ${c.what}`),
  ...report.notes,
]))
