import { formatDate, formatTime } from './dateFormat'

/** "Sat, Jan 16", with the year once it isn't this one. */
export function fieldDayLabel(d: Date): string {
  const year = d.getFullYear() !== new Date().getFullYear() ? ({ year: 'numeric' } as const) : {}
  return formatDate(d, { weekday: 'short', month: 'short', day: 'numeric', ...year }) // wall clock: the form's own value
}

/** "9:00 AM" */
export function fieldTimeLabel(d: Date): string {
  return formatTime(d, { hour: 'numeric', minute: '2-digit' }) // wall clock: the form's own value
}
