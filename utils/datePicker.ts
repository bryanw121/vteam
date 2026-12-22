/**
 * What the date field (components/DatePickerField*) shows and hands back. Every value is a "city
 * wall" Date (utils/cityTime): its local fields are the clock in the game's city.
 */
import { toCityWall } from './cityTime'
import { formatDate, formatTime } from './dateFormat'

const pad = (n: number) => String(n).padStart(2, '0')

/** The next full hour at least an hour from now, in the city: a new game's start, and what an unset field starts from. */
export function nextFullHour(now: Date = new Date()): Date {
  const d = toCityWall(now.getTime() + 60 * 60_000)
  if (d.getMinutes() > 0 || d.getSeconds() > 0) d.setHours(d.getHours() + 1, 0, 0, 0) // wall clock: the form's picker value
  return d
}

/** The earliest day a picker offers: today in the city, or the saved value's own day when that has passed (an old game being edited). */
export function earliestPick(value: Date | null, now: Date = new Date()): Date {
  const today = toCityWall(now)
  return value && value < today ? value : today
}

/** `day`'s date at `time`'s hour and minute, minutes in fives. */
export function withDayAndTime(day: Date, time: Date): Date {
  const minutes = Math.round(time.getMinutes() / 5) * 5 // wall clock: the picker's own value
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), minutes) // wall clock: the picker's own value
}

/** "2026-12-21", what an HTML date input takes. */
export function dateInputValue(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "Mon, Dec 21, 2026" */
export function pickedDayLabel(d: Date): string {
  return formatDate(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) // wall clock: the picker's own value
}

/** "7:00 PM" */
export function pickedTimeLabel(d: Date): string {
  return formatTime(d, { hour: 'numeric', minute: '2-digit' }) // wall clock: the picker's own value
}
