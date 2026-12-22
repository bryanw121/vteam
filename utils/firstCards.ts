import type { FeedDaySection } from '../types'

/**
 * What the web's Events feed draws first (Dec 21 2026): enough to fill the window, then everything
 * else right after that has been painted (`hooks/feed/useDrawRest`). Drawing all of it first kept the
 * splash up longer the more games there were. The estimates are on the small side, so the first draw
 * always reaches past the bottom of the window and the rest arrives out of sight.
 */
export const FIRST_CARDS = 8
export const FIRST_DAYS = 4
/** The shortest a phone card with its gap, a desktop row of two and a desktop day's header get, in px. */
const PHONE_CARD_PX = 90
const DESKTOP_ROW_PX = 90
const DESKTOP_DAY_PX = 60

/** How many cards a phone-sized window draws first. */
export function firstCardCount(windowHeight: number): number {
  return Math.max(FIRST_CARDS, Math.ceil(windowHeight / PHONE_CARD_PX) + 1)
}

/** Each day and the games of it to draw, up to `count` cards in all. A day keeps its whole section, so its header says every game. */
export function firstCards(sections: readonly FeedDaySection[], count: number): { section: FeedDaySection; shown: FeedDaySection['data'] }[] {
  const out: { section: FeedDaySection; shown: FeedDaySection['data'] }[] = []
  let left = count
  for (const section of sections) {
    if (left <= 0) break
    out.push({ section, shown: section.data.length > left ? section.data.slice(0, left) : section.data })
    left -= Math.max(1, section.data.length)
  }
  return out
}

/** How many desktop days (each showing at most `perDay` games, two a row) fill the window. */
export function firstDayCount(days: readonly { data: readonly unknown[] }[], perDay: number, windowHeight: number): number {
  let px = 0
  let n = 0
  for (const day of days) {
    if (n >= FIRST_DAYS && px >= windowHeight) break
    px += DESKTOP_DAY_PX + Math.ceil(Math.min(day.data.length, perDay) / 2) * DESKTOP_ROW_PX
    n++
  }
  return n
}
