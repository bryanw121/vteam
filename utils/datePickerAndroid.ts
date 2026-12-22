/** What Android's date and time buttons say, and what a dialog's answer means (its own file: the web would load it for nothing). */
import { formatDate, formatTime } from './dateFormat'

/** `day`'s date at `time`'s hour and minute, minutes in fives. */
export function withDayAndTime(day: Date, time: Date): Date {
  const minutes = Math.round(time.getMinutes() / 5) * 5 // wall clock: the picker's own value
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), minutes) // wall clock: the picker's own value
}

/** "Mon, Dec 21, 2026" */
export function pickedDayLabel(d: Date): string {
  return formatDate(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) // wall clock: the picker's own value
}

/** "7:00 PM" */
export function pickedTimeLabel(d: Date): string {
  return formatTime(d, { hour: 'numeric', minute: '2-digit' }) // wall clock: the picker's own value
}
