import { forgetOfflineTournament, markTournamentsChecked, offlineTournaments, saveOfflineTournaments, tournamentsCheckedAt } from '../../../lib/offlineTournaments'
import { isMyTournament, nearestTournaments, OFFLINE_RUNNING_MS } from '../../../utils/offlineTournaments'
import { fetchMyTournaments, fetchWholeTournaments } from './api'

/** A copy younger than this isn't read again. */
export const KEEP_TOURNAMENTS_EVERY_MS = 60 * 60 * 1000

/** Read `ids` again and keep the ones that are the viewer's; forget the rest. */
async function refresh(userId: string, ids: string[], now: number): Promise<void> {
  if (ids.length === 0) return
  const mine = (await fetchWholeTournaments(ids, userId)).filter(t => isMyTournament(t.tournament, t.mine.team, userId))
  saveOfflineTournaments(userId, mine, now)
  ids.filter(id => !mine.some(t => t.tournament.id === id)).forEach(id => forgetOfflineTournament(userId, id))
}

const youngIds = (userId: string, now: number) =>
  new Set(offlineTournaments(userId).filter(t => now - t.savedAt < KEEP_TOURNAMENTS_EVERY_MS).map(t => t.tournament.id))

/** The viewer just opened this one of theirs: keep it whole, unless the copy is under an hour old. */
export async function keepTournament(userId: string, id: string, now = Date.now()): Promise<void> {
  if (!youngIds(userId, now).has(id)) await refresh(userId, [id], now)
}

/**
 * Keep the viewer's tournaments on the device (#556), so they open at a venue with no signal even
 * if the player never opened them. Asks at most once an hour. True when it asked and they have some.
 */
export async function keepMyTournaments(userId: string, now = Date.now()): Promise<boolean> {
  if (now - tournamentsCheckedAt(userId) < KEEP_TOURNAMENTS_EVERY_MS) return false
  const listed = await fetchMyTournaments(userId, new Date(now - OFFLINE_RUNNING_MS).toISOString())
  const ids = nearestTournaments(listed, t => t, now).map(t => t.id)
  const young = youngIds(userId, now)
  const left = offlineTournaments(userId).map(t => t.tournament.id).filter(id => !ids.includes(id))
  await refresh(userId, [...ids.filter(id => !young.has(id)), ...left], now)
  markTournamentsChecked(userId, now)
  return ids.length > 0
}
