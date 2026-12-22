/**
 * A feed the size of the real one (Dec 21 2026): about 190 outside sessions in Austin over the month
 * the Events feed shows, where the shots fixtures have a dozen. What a screen costs per card only
 * shows at this size. Call it after `installSupabaseMock` (the newest route answers first).
 */
import { TIME_ZONE } from '../fixtures/time.mjs'

export const REAL_FEED_GAMES = 190
const DAY = 86_400_000

/** Runs the page's `Date` from `now`; timers and `performance.now()` stay real, so timings do too. */
export async function startClockAt(page, now) {
  await page.addInitScript(offset => {
    const Real = Date
    window.Date = class extends Real {
      constructor(...args) { if (args.length) super(...args); else super(Real.now() + offset) }
      static now() { return Real.now() + offset }
    }
  }, now.getTime() - Date.now())
}

/** A session's day in Austin, as the feed groups it: `YYYY-MM-DD`. */
export const sessionDay = s => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(s.starts_at))
const VENUES = ['Volleyworld', 'ATX Beach', 'Hanovers', 'ACES']

export function bigFeedSessions(now, games = REAL_FEED_GAMES) {
  return Array.from({ length: games }, (_, i) => {
    // Twenty minutes from now on, evenly over the feed's 31 days.
    const at = now.getTime() + 20 * 60_000 + (i / games) * 31 * DAY
    return {
      id: `big-${i}`, source_id: 'big', region: 'austin', title: `Coed Open Gym ${i}`, venue: VENUES[i % 4], city: 'Austin',
      surface: ['indoor', 'sand'][i % 2], session_type: 'open play', level: 'All levels', price: '$12',
      starts_at: new Date(at).toISOString(), ends_at: new Date(at + 2 * 3_600_000).toISOString(),
      signup_url: `https://example.com/x/${i}`, signup_label: 'Book on Volleyworld',
      note: 'Drop in, first come first served. Bring a white and a dark shirt.',
      verified_at: new Date(now.getTime() - 3_600_000).toISOString().slice(0, 10), updated_at: new Date(now.getTime() - 3_600_000).toISOString(),
      latitude: 30.4895, longitude: -97.5562,
    }
  })
}

/** Answers the feed's read with those sessions (the ones inside the span it asks for); `served` collects the ids of those in the months it is for. */
export async function installBigFeed(page, now, games = REAL_FEED_GAMES) {
  const sessions = bigFeedSessions(now, games)
  const served = new Set()
  await page.route('**/rpc/get_feed_span', async route => {
    if (route.request().method() === 'OPTIONS') return route.fallback()
    const { p_start: from, p_end: to } = route.request().postDataJSON()
    const external = sessions.filter(s => Date.parse(s.starts_at) >= Date.parse(from) && Date.parse(s.starts_at) < Date.parse(to))
    // The app asks a day extra on each side for other time zones (utils/monthKeys.ts) and shows those games
    // only when their own month is loaded, so they don't count as asked for.
    const DAY = 86_400_000
    external.filter(s => Date.parse(s.starts_at) >= Date.parse(from) + DAY && Date.parse(s.starts_at) < Date.parse(to) - DAY).forEach(s => served.add(s.id))
    await route.fulfill({ json: { events: [], tournaments: [], external, previews: [] }, headers: { 'access-control-allow-origin': '*' } })
  })
  return { sessions, served }
}
