// Real Mobile Safari (iOS Simulator) pull-to-refresh check, #35, through Appium's
// XCUITest driver. The swipe is a W3C touch action in the NATIVE_APP context,
// i.e. a real touch on the simulator screen, so Safari's own scrolling,
// rubber-banding and gestures all run.
//
//   bash e2e/mobile/start-appium.sh appium.log   then   IOS_DEVICE="iPhone 16" node e2e/mobile/ios-pull.mjs
//
// Needs webdriverio (installed by the workflow, not a project dependency).
// Ends with `OUTCOME pass | app | environment` (#424): a failed check is the app;
// a session that never opened, or a swipe that never reached the page, is the
// environment, which the workflow retries once on an erased simulator.
// Screenshots go to test-results/mobile/.
import { writeFileSync } from 'node:fs'
import { remote } from 'webdriverio'
import { AlertError, EnvironmentError, MIN_TOUCH_MOVES, PULL_TRAVEL_CSS, SESSION_LIMIT_MS, classifyMobileRun, countFeedReads, isEnvironmentMessage, swipePoints } from './outcome.mjs'
import { OUT, createReport } from './report.mjs'

const BASE = process.env.E2E_BASE_URL || 'http://localhost:8081'
const report = createReport('ios')

const options = {
  hostname: '127.0.0.1',
  port: 4723,
  logLevel: 'warn',
  // A cold simulator plus a WebDriverAgent build can take several minutes to open a session.
  connectionRetryTimeout: SESSION_LIMIT_MS,
  connectionRetryCount: 0,
  capabilities: {
    platformName: 'iOS',
    browserName: 'Safari',
    'appium:automationName': 'XCUITest',
    'appium:deviceName': process.env.IOS_DEVICE || 'iPhone 16',
    ...(process.env.IOS_VERSION ? { 'appium:platformVersion': process.env.IOS_VERSION } : {}),
    // The exact simulator the workflow booted: runners carry several with the same name.
    ...(process.env.IOS_UDID ? { 'appium:udid': process.env.IOS_UDID } : {}),
    // The workflow boots the simulator without a window. Without this Appium shuts it down and boots
    // it again with one, which took over 8 of the session's 10 minutes once (#723).
    'appium:isHeadless': true,
    // Nothing to reset on a simulator this run just booted. Appium would first end a Safari that isn't
    // running, and that one command hung for over 8 minutes on Dec 19 2026, twice (#723).
    'appium:noReset': true,
    'appium:simulatorStartupTimeout': 600_000,
    'appium:wdaLaunchTimeout': 300_000,
    'appium:newCommandTimeout': 300,
    // #424: Safari's web inspector can take longer than the ~5 s default to list a page on a
    // cold simulator ("did not return any connected web applications after 6844ms", Nov 27, 28).
    'appium:webviewConnectTimeout': 60_000,
    // Open Safari on the app, so the inspector has a real page to find.
    'appium:safariInitialUrl': `${BASE}/`,
    // vteam asks for the location on the first open (#590). The workflow turns Safari's location off
    // so nothing asks; if iOS still puts up an alert, say no to it rather than swipe at it (#723:
    // "Allow “Safari” to use your location?" covered the page every night from Dec 7 to 15 2026).
    'appium:autoDismissAlerts': true,
  },
}

// One session, never a second one beside it (#723, Dec 19 2026): when the first ran out of time
// Appium was still opening it, so a retry here had both of them resetting the same simulator until
// the job's own limit. The workflow's retry starts Appium again, on an erased simulator.
const openSession = () => remote(options)

async function waitFor(fn, ms) {
  const end = Date.now() + ms
  while (Date.now() < end) { if (await fn()) return true; await new Promise(r => setTimeout(r, 300)) }
  return false
}

let browser
/** Throws, naming it, when a system alert is over the page: the app asked for something, so it isn't the environment. */
async function alertOver() {
  const text = await browser?.getAlertText().catch(() => null)
  if (text) throw new AlertError(`an alert covers the page: "${String(text).replace(/\s+/g, ' ').slice(0, 120)}"`)
}
const shot = async name => writeFileSync(`${OUT}/${name}.png`, Buffer.from(await browser.takeScreenshot(), 'base64'))
try {
  try {
    browser = await openSession()
    await browser.url(`${BASE}/`)
    await browser.$('[data-testid="feed-filter-button"]').waitForExist({ timeout: 120_000 })
  } catch (e) {
    await alertOver()
    throw new EnvironmentError(`Safari never showed the feed: ${e.message.split('\n')[0]}`)
  }

  const feedReads = () => browser.execute(() => performance.getEntriesByType('resource').map(e => e.name)).then(countFeedReads)
  /** Until no new request has started for 2 s: a baseline taken mid-load counts a late read as a refetch. */
  const quiet = async () => {
    let last = -1
    for (let i = 0; i < 40; i++) {
      const n = await browser.execute(() => performance.getEntriesByType('resource').length)
      if (n === last) return
      last = n
      await new Promise(r => setTimeout(r, 2000))
    }
  }
  /** A real finger swipe on the simulator: from `startFrac` of the screen, down by `cssPx` (points = CSS px in Safari). */
  const rawSwipe = async (startFrac, cssPx) => {
    const web = await browser.getContext()
    await browser.switchContext('NATIVE_APP')
    const { width, height } = await browser.getWindowSize()
    const { from, to } = swipePoints(height, startFrac, cssPx, 1)
    await browser.action('pointer', { parameters: { pointerType: 'touch' } })
      .move({ x: Math.round(width / 2), y: from })
      .down()
      .pause(80)
      .move({ x: Math.round(width / 2), y: to, duration: 700 })
      .up()
      .perform()
    await browser.switchContext(web)
  }
  /** One swipe, checked to have reached the page (#424); once more if it didn't, then it's the environment. */
  const swipeDown = async (startFrac, cssPx, label) => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      await browser.execute(() => { window.__tm = { moves: 0, cancelable: 0 } })
      await rawSwipe(startFrac, cssPx)
      await new Promise(r => setTimeout(r, 400))
      const tm = await browser.execute(() => window.__tm)
      report.note(`${label} (${cssPx} CSS px, try ${attempt}): touchmove ${JSON.stringify(tm)}`)
      if (tm.moves >= MIN_TOUCH_MOVES) return
      await alertOver()
    }
    throw new EnvironmentError(`swipe never reached the page (${label})`)
  }

  await new Promise(r => setTimeout(r, 4000)) // first load settles
  await browser.execute(() => {
    window.__noReload = true
    window.__tm = { moves: 0, cancelable: 0 }
    window.addEventListener('touchmove', e => {
      window.__tm.moves++
      if (e.cancelable) window.__tm.cancelable++
    }, { passive: true, capture: true })
  })

  // 1. Pull at the top: refetches the feed, and Safari doesn't reload the page.
  await quiet()
  let before = await feedReads()
  await swipeDown(0.3, PULL_TRAVEL_CSS.long, 'pull at top')
  report.check(await waitFor(async () => (await feedReads()) > before, 15_000), 'pull at top refetches the feed')
  report.check(await browser.execute(() => window.__noReload === true), 'the page was not reloaded')
  await shot('ios-after-pull')

  // 2. Short pull: no refetch.
  await quiet()
  before = await feedReads()
  await swipeDown(0.3, PULL_TRAVEL_CSS.short, 'short pull')
  await new Promise(r => setTimeout(r, 2500))
  report.check((await feedReads()) === before, 'short pull below the threshold does not refetch')

  // 3. Mid-scroll: scrolls, never refreshes.
  await browser.execute(() => { document.body.style.minHeight = '6000px'; window.scrollTo(0, 800) })
  await new Promise(r => setTimeout(r, 500))
  await quiet()
  const yBefore = await browser.execute(() => window.scrollY)
  before = await feedReads()
  await swipeDown(0.3, PULL_TRAVEL_CSS.long, 'pull mid-scroll')
  await new Promise(r => setTimeout(r, 2500))
  const yAfter = await browser.execute(() => window.scrollY)
  report.note(`mid-scroll: scrollY ${yBefore} -> ${yAfter}`)
  report.check(yBefore > 0, 'the page was scrolled before the mid-scroll pull')
  report.check((await feedReads()) === before, 'pull mid-scroll does not refetch')
  report.check(yAfter < yBefore, 'pull mid-scroll scrolled the page up instead')
} catch (e) {
  const msg = e.message.split('\n')[0]
  // A session or swipe that never worked is the environment; anything else broke the run itself,
  // which counts as a failed check and is never retried.
  if (!(e instanceof AlertError) && (e instanceof EnvironmentError || isEnvironmentMessage(msg))) report.note(`environment: ${msg}`)
  else report.check(false, `the run finished (${msg})`)
} finally {
  if (browser) {
    await shot('ios-final').catch(() => {})
    await browser.deleteSession().catch(() => {})
  }
}
report.finish(classifyMobileRun([
  ...report.checks.map(c => `${c.ok ? 'PASS' : 'FAIL'} ${c.what}`),
  ...report.notes,
]))
