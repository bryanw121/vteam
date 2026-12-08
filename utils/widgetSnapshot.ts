import { cityDate, cityDateKey, cityTime, cityWallInstant, nextDateKey } from './cityTime'
import { eventAttendeeDisplayCount, parseEventDate, surfaceOf } from './index'
import { routes } from './routes'
import { APP_NAME } from '../constants/copy'
import { NO_WIDGET_GAME } from '../constants/widget'
import { eventEndMs, selectMyUpcomingEvents } from '../hooks/useMyUpcomingEvents'
import type { EventWithDetails, MyEventStatus, NextGameWidgetProps, WidgetGame, WidgetNearby, WidgetTimelineEntryProps } from '../types'

/**
 * The home and lock screen widget's words, worked out in the app (the widget only draws them).
 * Times are in the viewer's feed city (#527), never the phone's zone.
 */

const HOUR = 3_600_000
/** How far ahead the timeline is planned. WidgetKit asks again when it runs out, and the app replans on every open. */
export const WIDGET_TIMELINE_DAYS = 8
/** WidgetKit keeps a timeline small; past this the later entries are dropped. */
export const WIDGET_TIMELINE_MAX = 80

const SURFACE_LABEL: Record<string, string> = { sand: 'Sand', grass: 'Grass', indoor: 'Indoor' }

const STATUS_LABEL: Record<MyEventStatus, string> = {
  attending: 'Your next game',
  hosting: "You're hosting",
  waitlisted: 'On the waitlist',
  requested: 'Waiting for the host',
}

export type WidgetInput = {
  events: EventWithDetails[]
  userId: string | null
  cityName: string
  timeZone: string
}

const deepLink = (path: string) => `vteam://${path.replace(/^\//, '')}`

/** Whole days between two city dates ("2026-12-10" → "2026-12-12" = 2). */
function dayGap(fromKey: string, toKey: string): number {
  const [a, b] = [fromKey, toKey].map(k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) })
  return Math.round((b - a) / 86_400_000)
}

function gameFor(event: EventWithDetails, at: number, tz: string): WidgetGame {
  const start = parseEventDate(event.event_date)
  const startMs = start.getTime()
  const gap = dayGap(cityDateKey(at, tz), cityDateKey(startMs, tz))
  const started = startMs <= at
  const soon = started ? 'now' : gap <= 0 ? 'today' : gap === 1 ? 'tomorrow' : `in ${gap} days`
  const hoursLeft = (startMs - at) / HOUR
  const countdown = started ? 'Now' : hoursLeft < 1 ? 'Soon' : hoursLeft < 24 ? `${Math.floor(hoursLeft)}h` : `${Math.max(gap, 1)}d`
  const going = eventAttendeeDisplayCount(event)
  const max = event.max_attendees ?? null
  const left = max == null ? null : Math.max(0, max - going)
  const time = cityTime(start, undefined, tz) // "6:30 PM"
  const [clock, meridiem = ''] = time.split(/\s+/)
  const surface = surfaceOf(event)
  return {
    url: deepLink(routes.event(event.id) as string),
    title: event.title,
    when: `${cityDate(start, undefined, tz)} · ${time}`,
    weekday: cityDate(start, { weekday: 'short' }, tz).toUpperCase(),
    clock,
    meridiem,
    place: event.location ?? '',
    surface: surface ? SURFACE_LABEL[surface] : '',
    goingLabel: max == null ? `${going} going` : `${going}/${max} going`,
    fill: max ? Math.min(1, going / max) : 0,
    spotsLabel: left == null ? `${going} going` : left === 0 ? 'Full' : left === 1 ? '1 spot left' : `${left} spots left`,
    soon,
    countdown,
  }
}

/** Games still to start later on `at`'s city day: vteam games and outside sessions, not tournaments or cancelled games. */
function nearbyFor(events: EventWithDetails[], at: number, today: string, input: WidgetInput): WidgetNearby {
  const url = deepLink(routes.events() as string)
  const tz = input.timeZone
  if (cityDateKey(at, tz) !== today) {
    return { url, headline: `Games around ${input.cityName}`, detail: "Tap to see what's on" }
  }
  const later = events
    .filter(e => !e._isTournament && !e._program && !e.cancelled_at)
    .map(e => ({ e, ms: parseEventDate(e.event_date).getTime() }))
    .filter(({ ms }) => ms > at && cityDateKey(ms, tz) === today)
    .sort((a, b) => a.ms - b.ms)
  if (later.length === 0) {
    return { url, headline: 'No more games today', detail: `See what's on around ${input.cityName} this week` }
  }
  const first = later[0]
  return {
    url,
    headline: `${later.length} ${later.length === 1 ? 'game' : 'games'} around ${input.cityName}`,
    detail: `First at ${cityTime(first.ms, undefined, tz)} · ${first.e.title}`,
  }
}

/** What the widget shows at `at`. */
export function widgetPropsAt(input: WidgetInput, at: number, today: string = cityDateKey(at, input.timeZone)): NextGameWidgetProps {
  const mine = selectMyUpcomingEvents(input.events, input.userId, at)
  const next = mine[0]
  return {
    v: 1,
    app: APP_NAME,
    hasGame: !!next,
    game: next ? gameFor(next.event, at, input.timeZone) : NO_WIDGET_GAME,
    nearby: nearbyFor(input.events, at, today, input),
    label: next ? STATUS_LABEL[next.status] : 'Games near you today',
  }
}

/**
 * The widget's timeline from `now`: an entry whenever its words change (each city midnight, each
 * hour on the day before a game for the countdown, each start and end), so "in 2 days" turns into
 * "tomorrow" and a finished game gives way to the next without the app being opened.
 */
export function widgetTimeline(input: WidgetInput, now: number): WidgetTimelineEntryProps[] {
  const tz = input.timeZone
  const horizon = now + WIDGET_TIMELINE_DAYS * 24 * HOUR
  const instants = new Set<number>([now])

  let key = cityDateKey(now, tz)
  for (let i = 0; i < WIDGET_TIMELINE_DAYS; i++) {
    key = nextDateKey(key)
    const [y, m, d] = key.split('-').map(Number)
    instants.add(cityWallInstant(y, m, d, 0, 0, tz).getTime())
  }
  for (const { event } of selectMyUpcomingEvents(input.events, input.userId, now)) {
    const start = parseEventDate(event.event_date).getTime()
    if (start > horizon) break
    for (let t = start - 23 * HOUR; t < start; t += HOUR) instants.add(t)
    instants.add(start - HOUR)
    instants.add(start)
    instants.add(eventEndMs(event))
  }
  const today = cityDateKey(now, tz)
  return [...instants]
    .filter(t => t >= now && t <= horizon)
    .sort((a, b) => a - b)
    .slice(0, WIDGET_TIMELINE_MAX)
    .map(t => ({ date: new Date(t), props: widgetPropsAt(input, t, today) }))
}

/**
 * A key for a timeline that ignores when it was planned (its first entry is always "now"), so the
 * app writes to the widget only when what it would draw changes.
 */
export function timelineKey(entries: WidgetTimelineEntryProps[]): string {
  return JSON.stringify(entries.map((e, i) => [i === 0 ? 0 : e.date.getTime(), e.props]))
}
