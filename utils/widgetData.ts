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
  if (event.max_attendees == null) return 'Open'
  const left = event.max_attendees - eventAttendeeDisplayCount(event)
  if (left <= 0) return 'Waitlist'
  return left === 1 ? '1 spot' : `${left} spots`
}

/**
 * The widget's content from what the Events screen already has (Dec 12 2026): the viewer's next
 * game they're in or hosting (not waitlisted), and the open vteam games later today in the feed,
 * soonest first. Times and days are the city's. Pure, so the widget shows what Events shows.
 */
export function widgetSnapshot(events: EventWithDetails[], myUpcoming: MyUpcomingEvent[], now: number): WidgetSnapshot {
  const mine = myUpcoming.find(m => m.status === 'attending' || m.status === 'hosting')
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
    .filter(e => !e._isTournament && !e._external && !e._program && !e.cancelled_at && !mineIds.has(e.id))
    .map(e => ({ e, start: parseEventDate(e.event_date) }))
    .filter(({ start }) => start.getTime() > now && cityDateKey(start) === today)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
  return {
    ...(next ? { next } : {}),
    nearby: open.slice(0, WIDGET_NEARBY_MAX).map(({ e, start }) => ({
      title: e.title,
      time: cityTime(start),
      spots: spotsLabel(e),
      url: appUrl(routes.event(e.id)),
    })),
    nearbyCount: open.length,
    findUrl: appUrl(routes.events()),
  }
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
