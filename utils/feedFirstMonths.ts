import { localDateKey } from './index'
import { addMonths, enumerateMonths } from './monthKeys'

/**
 * The months the Events screen asks for when it opens (`app/(app)/(tabs)/(main)/index.tsx`):
 * the week strip's month(s) for the week holding `now` (a Sunday-to-Saturday week can
 * straddle two months), and on wide web also this month through 3 months on, so the
 * desktop feed isn't sparse. The hook batches what is asked in one tick into one span.
 *
 * The page's own early request (`feedSpanArgs`, utils/feedFirstSpan.ts) must cover exactly
 * this span, or the app throws it away and asks again; `__tests__/feedFirstSpan.test.ts`
 * checks the two on every day of two years, narrow and wide.
 */
export function feedFirstMonths(now: Date, wide: boolean): string[] {
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()) // device clock: which months to fetch; a day either way stays inside the span
  const weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6)
  const first = localDateKey(weekStart).substring(0, 7)
  const weekLast = localDateKey(weekEnd).substring(0, 7)
  if (!wide) return enumerateMonths(first, weekLast)
  const current = localDateKey(now).substring(0, 7)
  const last = addMonths(current, 3)
  return enumerateMonths(first, weekLast > last ? weekLast : last)
}
