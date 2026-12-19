import type { OfflineTournament, OfflineTournaments, Tournament, TournamentTeam } from '../types'

/**
 * Which tournaments a device keeps for when there's no signal (#556), and the shape they're kept
 * in. Pure rules; lib/offlineTournaments reads and writes the copy.
 */

/** Bump when the saved shape (the tournament page's reads) changes: an older copy is then dropped. */
export const OFFLINE_TOURNAMENTS_VERSION = 1
/** The nearest ones to today. */
export const OFFLINE_TOURNAMENTS_MAX = 5
const DAY = 24 * 60 * 60 * 1000
/** A finished one stays this long after it started (who won, the scores). */
export const OFFLINE_FINISHED_MS = 7 * DAY
/** One still running, or never closed by its host. */
export const OFFLINE_RUNNING_MS = 90 * DAY
/** The whole copy, in characters: 60 teams of 10 with their games fit, under the phone store's file limit and the issue's 2 MB. */
export const OFFLINE_TOURNAMENTS_MAX_CHARS = 600_000

/** On a team (a solo sign-up is one), or hosting it. */
export function isMyTournament(t: Pick<Tournament, 'created_by'>, team: Pick<TournamentTeam, 'id'> | null, userId: string): boolean {
  return t.created_by === userId || team !== null
}

type Dated = Pick<Tournament, 'start_date' | 'status'>

export function keepsTournament(t: Dated, now: number): boolean {
  const finished = t.status === 'completed' || t.status === 'cancelled'
  return new Date(t.start_date).getTime() + (finished ? OFFLINE_FINISHED_MS : OFFLINE_RUNNING_MS) > now
}

/** The ones worth keeping, nearest to today first. */
export function nearestTournaments<T>(items: T[], of: (item: T) => Dated, now: number): T[] {
  const away = (item: T) => Math.abs(new Date(of(item).start_date).getTime() - now)
  return items.filter(i => keepsTournament(of(i), now)).sort((a, b) => away(a) - away(b)).slice(0, OFFLINE_TOURNAMENTS_MAX)
}

/** The saved copy if it is ours to show: right version, right viewer, well formed. */
export function usableOfflineTournaments(raw: unknown, userId: string): OfflineTournaments | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Partial<OfflineTournaments>
  if (s.v !== OFFLINE_TOURNAMENTS_VERSION || s.owner !== userId || !Array.isArray(s.tournaments)) return null
  const tournaments = s.tournaments.filter(t => !!t && typeof t.savedAt === 'number' && typeof t.tournament?.id === 'string' && typeof t.tournament.start_date === 'string'
    && [t.prizes, t.teams, t.matches, t.pools, t.divisions, t.announcements].every(Array.isArray))
  return { v: OFFLINE_TOURNAMENTS_VERSION, owner: userId, checkedAt: typeof s.checkedAt === 'number' ? s.checkedAt : 0, tournaments }
}

/** `saved` with `fresh` replacing or joining it, unless what's saved was read later. */
export function mergeOfflineTournaments(saved: OfflineTournament[], fresh: OfflineTournament[], now: number): OfflineTournament[] {
  const byId = new Map(saved.map(t => [t.tournament.id, t]))
  fresh.forEach(t => {
    const old = byId.get(t.tournament.id)
    if (!old || old.savedAt <= t.savedAt) byId.set(t.tournament.id, t)
  })
  return nearestTournaments([...byId.values()], t => t.tournament, now)
}

/** What to store: the tournaments that fit, nearest to today first (the furthest ones go when it's too big). */
export function packOfflineTournaments(copy: OfflineTournaments, maxChars = OFFLINE_TOURNAMENTS_MAX_CHARS): string {
  const kept = [...copy.tournaments]
  for (;;) {
    const json = JSON.stringify({ ...copy, tournaments: kept } satisfies OfflineTournaments)
    if (json.length <= maxChars || kept.length === 0) return json
    kept.pop()
  }
}
