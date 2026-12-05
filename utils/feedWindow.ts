/**
 * The Events feed's window (Dec 4 2026): today through `FEED_WINDOW_DAYS` days ahead. The feed
 * drops games past it, stops loading months past it, and every calendar (the week strip, the day
 * sheet, the desktop month) draws later days struck through and doesn't let them be picked.
 * Pure: dates are 'YYYY-MM-DD' keys in the viewer's zone.
 */
import { FEED_WINDOW_DAYS } from '../constants/events'

function parse(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function key(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function addDays(dateKey: string, days: number): string {
  const d = parse(dateKey)
  return key(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days))
}

/** The last day the feed shows. */
export function feedWindowEnd(today: string, days = FEED_WINDOW_DAYS): string {
  return addDays(today, days - 1)
}

/** Is `date` a day the feed shows (today through the window's last day)? */
export function inFeedWindow(date: string, today: string, end = feedWindowEnd(today)): boolean {
  return date >= today && date <= end
}

/** The month key ('YYYY-MM') of the window's last day: the feed loads no month after it. */
export function feedWindowLastMonth(today: string, end = feedWindowEnd(today)): string {
  return end.substring(0, 7)
}

export type DaySheetCell = {
  date: string
  day: number
  /** Short month name on the 1st of a month ("Jan"), else ''. */
  month: string
  past: boolean
  inWindow: boolean
  /** Ends of the window band on this row: round that side. */
  bandStart: boolean
  bandEnd: boolean
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * The day sheet's weeks, Sunday first: from the week holding today through the week after the
 * window's last day, so the struck-through days past it show where the window stops.
 */
export function daySheetWeeks(today: string, end = feedWindowEnd(today)): DaySheetCell[][] {
  const t = parse(today)
  const first = new Date(t.getFullYear(), t.getMonth(), t.getDate() - t.getDay())
  const e = parse(end)
  const lastSaturday = new Date(e.getFullYear(), e.getMonth(), e.getDate() + (6 - e.getDay()) + 7)
  const weeks: DaySheetCell[][] = []
  for (let d = first; d <= lastSaturday; ) {
    const week: DaySheetCell[] = []
    for (let i = 0; i < 7; i++) {
      const k = key(d)
      const inWindow = inFeedWindow(k, today, end)
      week.push({
        date: k,
        day: d.getDate(),
        month: d.getDate() === 1 ? MONTHS[d.getMonth()] : '',
        past: k < today,
        inWindow,
        bandStart: inWindow && (i === 0 || k === today),
        bandEnd: inWindow && (i === 6 || k === end),
      })
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
    }
    weeks.push(week)
  }
  return weeks
}

/** How many days the week strip shows: the window plus two struck-through days past it. */
export function stripDayCount(days = FEED_WINDOW_DAYS): number {
  return days + 2
}
