import { deviceStore } from './deviceStore'
import { OFFLINE_TOURNAMENTS_KEY } from './offlineClear'
import { mergeOfflineTournaments, OFFLINE_TOURNAMENTS_VERSION, packOfflineTournaments, usableOfflineTournaments } from '../utils/offlineTournaments'
import type { OfflineTournament, OfflineTournaments } from '../types'

/**
 * The viewer's tournaments, kept whole on the device (#556) so the page opens at a venue with no
 * signal: the facts, teams, schedule, pools, divisions and announcements, with when they were read.
 * Like lib/offlineGames it belongs to one viewer and goes on sign-out and after a crash (lib/offlineClear).
 */

function read(userId: string): OfflineTournaments {
  const none: OfflineTournaments = { v: OFFLINE_TOURNAMENTS_VERSION, owner: userId, checkedAt: 0, tournaments: [] }
  try {
    const raw = deviceStore()?.getItem(OFFLINE_TOURNAMENTS_KEY)
    return (raw && usableOfflineTournaments(JSON.parse(raw), userId)) || none
  } catch {
    return none
  }
}

function write(copy: OfflineTournaments): void {
  try {
    deviceStore()?.setItem(OFFLINE_TOURNAMENTS_KEY, packOfflineTournaments(copy))
  } catch { /* full or private mode: it just won't open offline */ }
}

export function offlineTournaments(userId: string): OfflineTournament[] {
  return read(userId).tournaments
}

export function offlineTournament(userId: string, id: string): OfflineTournament | null {
  return read(userId).tournaments.find(t => t.tournament.id === id) ?? null
}

export function saveOfflineTournaments(userId: string, fresh: OfflineTournament[], now = Date.now()): void {
  if (fresh.length === 0) return
  const copy = read(userId)
  write({ ...copy, tournaments: mergeOfflineTournaments(copy.tournaments, fresh, now) })
}

/** The viewer is out of it, or it's gone. */
export function forgetOfflineTournament(userId: string, id: string): void {
  const copy = read(userId)
  const tournaments = copy.tournaments.filter(t => t.tournament.id !== id)
  if (tournaments.length < copy.tournaments.length) write({ ...copy, tournaments })
}

/** When the server was last asked which tournaments are the viewer's. */
export function tournamentsCheckedAt(userId: string): number {
  return read(userId).checkedAt
}
export function markTournamentsChecked(userId: string, at: number): void {
  write({ ...read(userId), checkedAt: at })
}
