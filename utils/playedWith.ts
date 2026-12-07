import { cityDate } from './cityTime'
import type { PlayedWithRow } from '../types'

/** "3 games · Sat, Nov 14" (one game: "Sat, Nov 14"). The time comes without a zone: it is UTC. */
export function playedWithCaption(row: Pick<PlayedWithRow, 'games_together' | 'last_played_at'>): string {
  const iso = /[Z+]/.test(row.last_played_at) ? row.last_played_at : `${row.last_played_at}Z`
  const day = cityDate(new Date(iso))
  return row.games_together > 1 ? `${row.games_together} games · ${day}` : day
}

/** Rows to draw: the first `initial` until "See all" is tapped. */
export function visiblePlayedWith<T>(rows: T[], initial: number, expanded: boolean): T[] {
  return expanded ? rows : rows.slice(0, initial)
}

/** How long a game's recap offers "You played with" (#442: a week, while people remember the game). */
export const PLAYED_WITH_RECAP_MS = 7 * 24 * 3_600_000

export function showPlayedWith(endedAtMs: number, nowMs: number): boolean {
  return nowMs >= endedAtMs && nowMs < endedAtMs + PLAYED_WITH_RECAP_MS
}
