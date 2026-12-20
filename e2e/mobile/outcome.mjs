// Shared by the real-phone pull-to-refresh checks (#424): what counts as the feed's
// own read, how far to swipe, and what kind of failure a run was. Pure, so
// __tests__/mobileOutcome.test.ts checks it against the logs of real failed nights.

/**
 * The reads a pull makes: the feed RPC, or the separate queries useMonthEvents falls back
 * to when it is missing. Not every REST call (#424: a late startup read used to count as a
 * refetch, or break "no refetch"), nor every read of `events`: the feed asks for a range of
 * dates, while the games kept for offline (#556, hooks/useKeepMyGames, 12 s after Events opens)
 * and a game page ask by id.
 */
export const FEED_READ_RE = /\/rest\/v1\/(rpc\/get_feed_span\b|events\?.*\bevent_date=gte\.)/

/** How many of the page's resource entries are feed reads. */
export function countFeedReads(names) {
  return names.filter(n => FEED_READ_RE.test(n)).length
}

/** Mirrors lib/pullGesture.ts: a pull counts `PULL_RESISTANCE` of the finger's travel and refreshes at `PULL_TRIGGER`. */
export const PULL = { trigger: 64, resistance: 0.45 }

/**
 * Finger travel in CSS pixels for each step: the long pull clears the trigger with room to
 * spare, the short one stays well under it, on any screen (they were fractions of the screen
 * height, so the distance changed with the device).
 */
export const PULL_TRAVEL_CSS = {
  long: Math.ceil((PULL.trigger * 3) / PULL.resistance), // 427 px → 192 px of pull
  short: Math.floor((PULL.trigger * 0.4) / PULL.resistance), // 56 px → 25 px of pull
}

/** A swipe from `startFrac` of the screen down by `cssPx`, in the driver's units (`scale`: device px per CSS px). */
export function swipePoints(screenHeight, startFrac, cssPx, scale) {
  const from = Math.round(screenHeight * startFrac)
  const to = Math.min(Math.round(from + cssPx * scale), screenHeight - 2)
  return { from, to }
}

/** Fewer touchmoves than this reaching the page means the swipe never really arrived. */
export const MIN_TOUCH_MOVES = 3

/**
 * Safari's one session gets this long to open (#723). Appium keeps the connection longer than
 * this (start-appium.sh), so it is always this check that gives up, with a reason. It opened
 * in 3 to 12.5 minutes on the runs read (Dec 16 to 20 2026): the simulator can stall after a boot.
 */
export const SESSION_LIMIT_MS = 15 * 60_000

/** Thrown for anything that is the phone or browser, not the app. */
export class EnvironmentError extends Error {}

/** Thrown when a system alert covers the page (#723): something the app asked for, never the environment. */
export class AlertError extends Error {}

/** Messages that mean the simulator, emulator or browser never got going (seen on real nights). */
const ENVIRONMENT_PATTERNS = [
  /remote debugger did not return any connected web applications/i,
  /Target page, context or browser has been closed/i,
  /no Android device\/emulator visible to adb/i,
  /Could not start a new session/i,
  /socket hang up|UND_ERR_SOCKET|ECONNREFUSED/i,
  /swipe never reached the page/i,
]

/** A line that reads like the phone or browser going away rather than the app failing. */
export function isEnvironmentMessage(line) {
  return ENVIRONMENT_PATTERNS.some(re => re.test(line))
}

/**
 * What a run's log says happened: `pass`, `app` (a check failed: the app is wrong) or
 * `environment` (the phone or browser never got going; worth one retry on a fresh device).
 * A FAIL line always wins: a check that ran and failed is never retried away.
 * @param {string[]} lines
 * @returns {'pass' | 'app' | 'environment'}
 */
export function classifyMobileRun(lines) {
  const outcome = lines.map(l => /^OUTCOME (pass|app|environment)\b/.exec(l)?.[1]).filter(Boolean).pop()
  if (lines.some(l => /^FAIL /.test(l))) return 'app'
  if (outcome) return outcome
  if (lines.some(isEnvironmentMessage)) return 'environment'
  return lines.some(l => /^PASS /.test(l)) ? 'pass' : 'environment'
}

/** The job summary table: one row per check, then the swipe measurements. */
export function summaryMarkdown(platform, outcome, checks, notes = []) {
  const icon = { pass: '✅', app: '❌', environment: '⚠️' }[outcome]
  const rows = checks.map(c => `| ${c.ok ? 'PASS' : 'FAIL'} | ${c.what} |`).join('\n')
  const extra = notes.length ? `\n\n${notes.map(n => `- ${n}`).join('\n')}` : ''
  const word = { pass: 'passed', app: 'a check failed (the app)', environment: "the phone or browser never got going (environment, not the app)" }[outcome]
  return `### ${icon} Pull-to-refresh on ${platform}: ${word}\n\n| | Check |\n|---|---|\n${rows || '| | (no check ran) |'}${extra}\n`
}
