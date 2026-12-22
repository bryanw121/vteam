import { MAX_SERIES_GAMES, type RecurrenceCadence } from '../constants/events'

/** Default "repeat until" date for a new recurring series: four weeks after the first event. */
export function defaultRecurrenceEndDate(from: Date): Date {
  const d = new Date(from)
  d.setDate(d.getDate() + 28)
  return d
}

/**
 * Every start time a (possibly recurring) event series produces.
 *
 * - Not recurring: just `startDate`.
 * - Monthly: the same day-of-month and time, one month apart, through `endDate`; the month's last
 *   day when it is shorter (from the 31st: Jan 31, Feb 28, Mar 31).
 * - Weekly / bi-weekly: each selected weekday (default: the start date's own),
 *   every 1 / 2 weeks, from `startDate` through `endDate`.
 *
 * `endDate` is a day: a game on it counts whatever the time, so changing the start time later
 * never drops the last game.
 *
 * Stops one past MAX_SERIES_GAMES: enough for the form to say it's too many, however far the end is.
 *
 * Times are local wall-clock: a 7:00 PM event stays at 7:00 PM across a
 * daylight-saving change (dates are built with `setDate` / `setHours`, never by
 * adding 24-hour blocks of milliseconds).
 */
export function generateEventDates(
  startDate: Date,
  enabled: boolean,
  days: number[],
  cadence: RecurrenceCadence,
  endDate: Date,
): Date[] {
  if (!enabled) return [startDate]

  const h = startDate.getHours() // wall clock: the host form's wall value
  const m = startDate.getMinutes() // wall clock: the host form's wall value
  const dates: Date[] = []
  const lastDay = new Date(endDate)
  lastDay.setHours(23, 59, 59, 999)
  const first = new Date(startDate)
  first.setSeconds(0, 0)
  const full = () => dates.length > MAX_SERIES_GAMES

  if (cadence === 'monthly') {
    const monthly = (i: number) => {
      const y = startDate.getFullYear(), month = startDate.getMonth() + i
      const daysInMonth = new Date(y, month + 1, 0).getDate()
      return new Date(y, month, Math.min(startDate.getDate(), daysInMonth), h, m)
    }
    for (let i = 0, d = startDate; d <= lastDay && !full(); d = monthly(++i)) dates.push(new Date(d))
    return dates
  }

  const stepDays = cadence === 'biweekly' ? 14 : 7
  const selectedDays = days.length > 0 ? days : [startDate.getDay()] // wall clock: the host form's wall value

  const weekSunday = new Date(startDate)
  weekSunday.setDate(weekSunday.getDate() - weekSunday.getDay()) // wall clock: the host form's wall value
  weekSunday.setHours(h, m, 0, 0)

  const cursor = new Date(weekSunday)
  while (cursor <= lastDay && !full()) {
    for (const dayIdx of [...selectedDays].sort((a, b) => a - b)) {
      const d = new Date(cursor)
      d.setDate(d.getDate() + dayIdx)
      d.setHours(h, m, 0, 0)
      if (d >= first && d <= lastDay && !full()) dates.push(new Date(d))
    }
    cursor.setDate(cursor.getDate() + stepDays)
  }

  return dates
}
