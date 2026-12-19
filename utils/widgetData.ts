import { cityDate, cityDateKey, cityTime } from './cityTime'
import { parseEventDate } from './eventDate'
import { eventAttendeeDisplayCount } from './index'
import { routes } from './routes'
import type { EventWithDetails, MyUpcomingEvent, WidgetSnapshot } from '../types'

/** The app's URL scheme (app.json `scheme`): a widget tap opens `vteam:///event/<id>` in the app. */
const SCHEME = 'vteam://'
/** The widget's medium size lists this many games near you today. */
export const WIDGET_NEARBY_MAX = 2

const appUrl = (path: string) => SCHEME + path

/** "Today", "Tomorrow" or "Sat, Dec 13", in the city. */
function dayLabel(start: Date, now: number): string {
  const key = cityDateKey(start)
  if (key === cityDateKey(now)) return 'Today'
  if (key === cityDateKey(now + 86_400_000)) return 'Tomorrow'
  return cityDate(start)
}

function spotsLabel(event: EventWithDetails): string {
  // Outside sessions (Skelly) have no player count here: show where it is instead.
  if (event._external) return event._external.venue || 'Outside session'
  if (event.max_attendees == null) return 'Open'
  const left = event.max_attendees - eventAttendeeDisplayCount(event)
  if (left <= 0) return 'Waitlist'
  return left === 1 ? '1 spot' : `${left} spots`
}

/** A game you're in stays your "next" this long after it starts (it's still on). */
const NEXT_GRACE_MS = 2 * 3_600_000

/** Where a widget row opens: a vteam game's page, or the outside session's sheet on Events. */
function rowUrl(event: EventWithDetails): string {
  return appUrl(event._external ? routes.events({ session: event._external.id }) : routes.event(event.id))
}

/**
 * The widget's content from what the Events screen already has (Dec 12 2026): the viewer's next
 * game they're in or hosting (not waitlisted), and the games later today in the feed (vteam games
 * and outside sessions, as Events lists them; Dec 14 2026 it showed none while Events had several),
 * soonest first. Times and days are the city's. Pure, so the widget shows what Events shows.
 */
export function widgetSnapshot(
  events: EventWithDetails[],
  myUpcoming: MyUpcomingEvent[],
  now: number,
  hidden: ReadonlySet<string> = new Set(),
): WidgetSnapshot {
  const mine = myUpcoming.find(
    m => (m.status === 'attending' || m.status === 'hosting') && parseEventDate(m.event.event_date).getTime() + NEXT_GRACE_MS > now,
  )
  const next = mine
    ? (() => {
        const start = parseEventDate(mine.event.event_date)
        return {
          title: mine.event.title,
          day: dayLabel(start, now),
          time: cityTime(start),
          place: mine.event.location ?? '',
          url: appUrl(routes.event(mine.event.id)),
        }
      })()
    : undefined
  const today = cityDateKey(now)
  const mineIds = new Set(myUpcoming.map(m => m.event.id))
  const open = events
    .filter(e => !e._isTournament && !e._program && !e.cancelled_at && !mineIds.has(e.id) && !hidden.has(e.id))
    .map(e => ({ e, start: parseEventDate(e.event_date) }))
    .filter(({ start }) => start.getTime() > now && cityDateKey(start) === today)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
  return {
    ...(next ? { next } : {}),
    nearby: open.slice(0, WIDGET_NEARBY_MAX).map(({ e, start }) => ({
      title: e.title,
      time: cityTime(start),
      spots: spotsLabel(e),
      url: rowUrl(e),
    })),
    nearbyCount: open.length,
    findUrl: appUrl(routes.events()),
  }
}

/** Widget content only changes when a game starts or the day turns, so the widget gets a timeline. */
const TIMELINE_HOURS = 36
const TIMELINE_MAX = 48

/**
 * What the widget shows from now on (Dec 14 2026): a snapshot now, again as each game starts
 * (it drops off "today"), and at each city midnight in the next day and a half ("Tomorrow" becomes
 * "Today"). So it stays right between opens of the app. Past the limit the latest game starts go,
 * never a midnight.
 */
export function widgetTimeline(
  events: EventWithDetails[],
  myUpcoming: MyUpcomingEvent[],
  now: number,
  hidden: ReadonlySet<string> = new Set(),
): { date: Date; props: WidgetSnapshot }[] {
  const until = now + TIMELINE_HOURS * 3_600_000
  const times = new Set<number>([now])
  const addIfAhead = (t: number) => { if (t > now && t < until) times.add(t + 1000) }
  for (const e of events) addIfAhead(parseEventDate(e.event_date).getTime())
  for (const m of myUpcoming) addIfAhead(parseEventDate(m.event.event_date).getTime() + NEXT_GRACE_MS)
  // Each city midnight ahead: step by the hour to the next day, then back by the minute to its start.
  const midnights = new Set<number>()
  let dayKey = cityDateKey(now)
  for (let t = now + 3_600_000; t < until; t += 3_600_000) {
    if (cityDateKey(t) === dayKey) continue
    let m = t
    while (cityDateKey(m - 60_000) !== dayKey) m -= 60_000
    times.add(m)
    midnights.add(m)
    dayKey = cityDateKey(t)
  }
  const out: { date: Date; props: WidgetSnapshot }[] = []
  let last = ''
  for (const t of [...times].sort((a, b) => a - b)) {
    const props = widgetSnapshot(events, myUpcoming, t, hidden)
    const json = JSON.stringify(props)
    if (json === last) continue
    last = json
    out.push({ date: new Date(t), props })
  }
  if (out.length <= TIMELINE_MAX) return out
  const isMidnight = (entry: { date: Date }) => midnights.has(entry.date.getTime())
  const kept = new Set(out.filter(entry => !isMidnight(entry)).slice(0, TIMELINE_MAX - midnights.size))
  return out.filter(entry => isMidnight(entry) || kept.has(entry))
}

/**
 * A copy with every `null` left out, at any depth (Dec 14 2026). The iPhone widget's native side
 * throws on null ("Cannot cast null to non-optional 'Any'"); a missing field is fine.
 */
export function withoutNulls<T>(value: T): T {
  if (Array.isArray(value)) return value.filter(v => v !== null).map(withoutNulls) as T
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) if (v !== null && v !== undefined) out[k] = withoutNulls(v)
    return out as T
  }
  return value
}
