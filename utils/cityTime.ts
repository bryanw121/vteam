/**
 * Game times in the game's city, never the phone's (#527, the Dec 4 2026 tenet "times show in
 * the event's or city's zone, never the device's").
 *
 * Before this, every card, rail, day section and event page read the device's clock: a 7:00 PM
 * Austin game read 5:00 PM on a phone set to Los Angeles and "Tomorrow · 1:00 AM" in a London
 * browser, while its share text and reminder push (EVENT_TIME_ZONE) said 7:00 PM.
 *
 * The zone is the viewer's feed city's (`FEED_REGIONS[].timeZone`, set by `useCityTimeZoneSync`
 * from `useFeedCity()`): the feed shows one city at a time, so its games share its zone. It is
 * module-level, like `lib/query`'s cache, so pure helpers read it without threading it through
 * every call. Defaults to EVENT_TIME_ZONE.
 *
 * Calendar days (a week strip cell, "2026-12-05") are zone-free: build and compare them as date
 * keys. Instants (a game's start, now) go through `cityParts` / `cityDateKey` / `formatInCity`.
 *
 * Pure, no React Native: `api/` can import it.
 */
import { EVENT_TIME_ZONE } from '../constants/time'
import { FEED_REGIONS } from '../constants/feedRegions'
import { deviceTimeZone, formatDate, formatDateParts, formatDateTime, formatTime } from './dateFormat'

let zone: string = EVENT_TIME_ZONE

/** The zone game times are shown in: the viewer's feed city's. */
export function cityTimeZone(): string {
  return zone
}

/** Called by `useCityTimeZoneSync` when the feed city changes (and by tests). */
export function setCityTimeZone(next: string | null | undefined): void {
  zone = next || EVENT_TIME_ZONE
}

/** A covered city's zone; EVENT_TIME_ZONE for an unknown id. */
export function regionTimeZone(regionId: string | null | undefined): string {
  return FEED_REGIONS.find(r => r.id === regionId)?.timeZone ?? EVENT_TIME_ZONE
}

export type CityParts = { year: number; month: number; day: number; hour: number; minute: number; weekday: number }

/** Wall-clock fields of `instant` in the city (month 1–12, weekday 0 = Sunday). */
export function cityParts(instant: Date | number, tz: string = zone): CityParts {
  const parts = formatDateParts(instant, { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', weekday: 'short' })
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? ''
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')) % 24,
    minute: Number(get('minute')),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday')),
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "2026-12-05": the city's calendar day for `instant`. */
export function cityDateKey(instant: Date | number, tz: string = zone): string {
  const p = cityParts(instant, tz)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

/** Today in the city. */
export function cityToday(now: Date | number = Date.now(), tz: string = zone): string {
  return cityDateKey(now, tz)
}

/** The day after `key` ("2026-12-31" → "2027-01-01"); zone-free calendar arithmetic. */
export function nextDateKey(key: string, days = 1): string {
  const [y, m, d] = key.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

/** `formatTime` in the city ("7:00 PM"). */
export function cityTime(instant: Date | number, options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }, tz: string = zone): string {
  return formatTime(instant, { ...options, timeZone: tz })
}

/** `formatDate` in the city ("Sat, Dec 5"). */
export function cityDate(instant: Date | number, options: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }, tz: string = zone): string {
  return formatDate(instant, { ...options, timeZone: tz })
}

/** `formatDateTime` in the city. */
export function cityDateTime(instant: Date | number, options: Intl.DateTimeFormatOptions, tz: string = zone): string {
  return formatDateTime(instant, { ...options, timeZone: tz })
}

/** "7pm", "7:30pm": the compact clock outside sessions use, in the city. */
export function cityClock(instant: Date | number, withMeridiem = true, tz: string = zone): string {
  const { hour, minute } = cityParts(instant, tz)
  const h = hour % 12 || 12
  const base = minute ? `${h}:${pad(minute)}` : `${h}`
  return withMeridiem ? `${base}${hour < 12 ? 'am' : 'pm'}` : base
}

/** Minutes east of UTC for `tz` at `instant`. */
function offsetMinutes(instant: Date | number, tz: string): number {
  const p = cityParts(instant, tz)
  const t = typeof instant === 'number' ? instant : instant.getTime()
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
  return Math.round((asUtc - Math.floor(t / 60_000) * 60_000) / 60_000)
}

/**
 * The game's time on the viewer's own clock ("5:30 PM"), or null when the phone is on the city's
 * time at that moment (nothing to add). For the event page's "5:30 PM your time" line.
 */
export function deviceTimeIfDifferent(instant: Date | number, tz: string = zone, device: string = deviceTimeZone()): string | null {
  if (offsetMinutes(instant, tz) === offsetMinutes(instant, device)) return null
  return formatTime(instant, { hour: 'numeric', minute: '2-digit', timeZone: device })
}

/**
 * Pickers edit a wall clock (react-native-web's inputs and the native picker read and set a
 * Date's local fields), so the host form keeps its start as a "city wall" Date: its local fields
 * are the city's wall-clock time (#527 part 2: a host in Pacific time who typed 7:00 PM saved a
 * 9:00 PM Austin game). Convert at the edges only: `toCityWall` when the form is filled from an
 * instant, `fromCityWall` for what a save writes. Never compare a wall Date with a real instant.
 */
export function toCityWall(instant: Date | number, tz: string = zone): Date {
  const p = cityParts(instant, tz)
  const seconds = new Date(instant).getUTCSeconds()
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, seconds)
}

/** The instant a city-wall Date stands for. */
export function fromCityWall(wall: Date, tz: string = zone): Date {
  return cityWallInstant(wall.getFullYear(), wall.getMonth() + 1, wall.getDate(), wall.getHours(), wall.getMinutes(), tz, wall.getSeconds())
}

/** The instant whose wall clock in `tz` reads y-m-d h:min (month 1–12). */
export function cityWallInstant(y: number, month: number, d: number, h = 0, min = 0, tz: string = zone, sec = 0): Date {
  const guess = Date.UTC(y, month - 1, d, h, min, sec)
  const first = guess - offsetMinutes(guess, tz) * 60_000
  // Again from the first answer, for a guess on the other side of a clock change.
  return new Date(guess - offsetMinutes(first, tz) * 60_000)
}
