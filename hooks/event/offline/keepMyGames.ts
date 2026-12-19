import { forgetOfflineGame, offlineGames, saveOfflineGames } from '../../../lib/offlineGames'
import { isMyGame } from '../../../utils/offlineGames'
import { fetchGames } from './api'

/** A copy younger than this isn't read again. */
export const KEEP_GAMES_EVERY_MS = 60 * 60 * 1000

/**
 * Read and keep the viewer's `listed` games (#556): the ones whose copy is missing or over an hour
 * old, plus any kept one the feed no longer lists as theirs, which is dropped if they are out of it.
 */
export async function keepMyGames(userId: string, listed: string[], now = Date.now()): Promise<void> {
  const kept = offlineGames(userId)
  const young = new Set(kept.filter(g => now - g.savedAt < KEEP_GAMES_EVERY_MS).map(g => g.event.id))
  const need = [...listed.filter(id => !young.has(id)), ...kept.map(g => g.event.id).filter(id => !listed.includes(id))]
  if (need.length === 0) return
  const mine = (await fetchGames(need)).filter(g => isMyGame(g.event, g.cohosts, userId))
  saveOfflineGames(userId, mine, now)
  need.filter(id => !mine.some(g => g.event.id === id)).forEach(id => forgetOfflineGame(userId, id))
}
