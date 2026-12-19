import { useEffect } from 'react'
import { FEED_FILL_GAMES } from '../../constants/events'
import type { FillFeedInput } from '../../types'

/**
 * Loads the next month by itself while the feed shows too little to scroll (Dec 19 2026). Phones
 * open with only this week's month, and later months load on scroll: near a month's end, in a
 * quiet city or under a narrow filter that month can have nothing left, the page can't scroll,
 * and Events said "No upcoming games" with January full. Stops at `FEED_FILL_GAMES` games, the
 * window's last month, or a failed read. Returns true while there is more to load, so the
 * screen keeps its spinner instead of flashing the empty message.
 */
export function useFillFeed({ shown, loading, failed, nextMonth, lastMonth, loadMonth }: FillFeedInput): boolean {
  const filling = !loading && !failed && shown < FEED_FILL_GAMES && nextMonth <= lastMonth
  useEffect(() => {
    if (filling) loadMonth(nextMonth)
  }, [filling, nextMonth, loadMonth])
  return filling
}
