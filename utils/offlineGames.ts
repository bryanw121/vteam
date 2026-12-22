import type { EventAttendeeWithProfile, EventCohostWithProfile, EventWithDetails, OfflineGame, OfflineGames } from '../types'
import { parseEventDate } from './eventDate'

/**
 * Which games a device keeps for when there's no signal (#556), and the shape they're kept in.
 * Pure rules; lib/offlineGames reads and writes the copy.
 */

/** Bump when the saved shape (the event page's reads) changes: an older copy is then dropped. */
export const OFFLINE_GAMES_VERSION = 2
/** Games starting within this are kept. */
export const OFFLINE_AHEAD_MS = 14 * 24 * 60 * 60 * 1000
/** A game stays this long after it ends (the drive home, who was there). */
export const OFFLINE_AFTER_MS = 12 * 60 * 60 * 1000
/** The whole copy, in characters: under the phone store's file limit (lib/deviceStore) and, with the tournaments' (utils/offlineTournaments), the issue's 2 MB. */
export const OFFLINE_MAX_CHARS = 250_000

const endOf = (e: Pick<EventWithDetails, 'event_date' | 'duration_minutes'>) => parseEventDate(e.event_date).getTime() + (e.duration_minutes ?? 120) * 60_000

/** Going, waitlisted, asked to join, hosting or co-hosting: the games worth opening without signal. */
export function isMyGame(event: EventWithDetails, cohosts: Pick<EventCohostWithProfile, 'user_id'>[], userId: string): boolean {
  if (event.created_by === userId || cohosts.some(c => c.user_id === userId)) return true
  const rows = (event.event_attendees ?? []) as Pick<EventAttendeeWithProfile, 'user_id' | 'status'>[]
  const status = rows.find(a => a.user_id === userId)?.status
  return status === 'attending' || status === 'waitlisted' || status === 'requested'
}

export function inOfflineWindow(event: Pick<EventWithDetails, 'event_date' | 'duration_minutes'>, now: number): boolean {
  const startsAt = parseEventDate(event.event_date).getTime()
  return startsAt < now + OFFLINE_AHEAD_MS && endOf(event) + OFFLINE_AFTER_MS > now
}

/** The saved copy if it is ours to show: right version, right viewer, well formed. */
export function usableOfflineGames(raw: unknown, userId: string): OfflineGames | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Partial<OfflineGames>
  if (s.v !== OFFLINE_GAMES_VERSION || s.owner !== userId || !Array.isArray(s.games)) return null
  const games = s.games.filter(g => !!g && typeof g.savedAt === 'number' && !!g.event?.id && typeof g.event.event_date === 'string' && Array.isArray(g.guests) && Array.isArray(g.cohosts))
  return { v: OFFLINE_GAMES_VERSION, owner: userId, games }
}

/** `saved` with `fresh` replacing or joining it: past games dropped, soonest first. */
export function mergeOfflineGames(saved: OfflineGame[], fresh: OfflineGame[], now: number): OfflineGame[] {
  const ids = new Set(fresh.map(g => g.event.id))
  return [...fresh, ...saved.filter(g => !ids.has(g.event.id))]
    .filter(g => inOfflineWindow(g.event, now))
    .sort((a, b) => a.event.event_date.localeCompare(b.event.event_date))
}

/** What to store: the games that fit, soonest first (the furthest ones go when it's too big). */
export function packOfflineGames(owner: string, games: OfflineGame[], maxChars = OFFLINE_MAX_CHARS): string {
  const kept = [...games]
  for (;;) {
    const json = JSON.stringify({ v: OFFLINE_GAMES_VERSION, owner, games: kept } satisfies OfflineGames)
    if (json.length <= maxChars || kept.length === 0) return json
    kept.pop()
  }
}
