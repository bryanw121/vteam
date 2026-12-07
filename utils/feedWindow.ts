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
  past: boolean
  inWindow: boolean
  /** Ends of the window band on this row: round that side. */
  bandStart: boolean
  bandEnd: boolean
}

export type DaySheetMonth = {
  /** YYYY-MM */
  key: string
  /** "December 2026" */
  title: string
  /** Sunday-first rows; null where a day belongs to the month before or after. */
  weeks: (DaySheetCell | null)[][]
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/**
 * The day sheet as a standard calendar (Dec 6 2026, #573): one block per month, today's month
 * through the month the window ends in, each a "December 2026" heading over Sunday-first rows
 * with blanks before the 1st and after the last day. Days before today and after the window
 * can't be picked; the window carries the band.
 */
export function daySheetMonths(today: string, end = feedWindowEnd(today)): DaySheetMonth[] {
  const t = parse(today)
  const e = parse(end)
  const months: DaySheetMonth[] = []
  for (let m = new Date(t.getFullYear(), t.getMonth(), 1); m <= e; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const daysIn = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()
    const cells: (DaySheetCell | null)[] = Array.from({ length: m.getDay() }, () => null) // wall clock: calendar cells built from y, m, d
    for (let day = 1; day <= daysIn; day++) {
      const d = new Date(m.getFullYear(), m.getMonth(), day)
      const k = key(d)
      const inWindow = inFeedWindow(k, today, end)
      const col = d.getDay() // wall clock: calendar cells built from y, m, d
      cells.push({
        date: k,
        day,
        past: k < today,
        inWindow,
        bandStart: inWindow && (col === 0 || day === 1 || k === today),
        bandEnd: inWindow && (col === 6 || day === daysIn || k === end),
      })
    }
    while (cells.length % 7) cells.push(null)
    const weeks: (DaySheetCell | null)[][] = []
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
    months.push({ key: k2(m), title: `${MONTH_NAMES[m.getMonth()]} ${m.getFullYear()}`, weeks })
  }
  return months
}

const k2 = (m: Date) => `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`

/** How many days the week strip shows: the window plus two struck-through days past it. */
export function stripDayCount(days = FEED_WINDOW_DAYS): number {
  return days + 2
}
