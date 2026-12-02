// Admin metrics → Refunds (#454). Its own module: utils/metrics loads on every first visit
// (Profile's admin check), and these are only used by the Refunds tab.
import type { RefundTiming } from '../types'
/** Refund metrics (#454): when before the game players asked, as the Refunds tab says it. */
export const REFUND_TIMING_LABELS: Record<RefundTiming, string> = {
  week: 'A week or more before',
  days: '2 to 7 days before',
  day: '1 to 2 days before',
  hours: 'Under 24 hours before',
  after: 'After it started',
}

/** Hours as people say them: "45 min", "5 h", "3.5 days". */
export function hoursLabel(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return '–'
  const h = Math.abs(hours)
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`
  if (h < 48) return `${Math.round(h)} h`
  const days = Math.round((h / 24) * 10) / 10
  return `${days} days`
}
