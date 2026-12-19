import { deviceStore } from './deviceStore'
import { OFFLINE_GAMES_KEY } from './offlineGamesClear'
import { mergeOfflineGames, packOfflineGames, usableOfflineGames } from '../utils/offlineGames'
import type { OfflineGame } from '../types'

/**
 * The viewer's games, kept whole on the device (#556) so the game page opens with no signal: the
 * event with its players, the +1s and the co-hosts, each with when it was read. Web keeps it in
 * localStorage and the phone apps in a file (lib/deviceStore).
 *
 * Belongs to one viewer: read only for them, replaced when someone else's is written, deleted on
 * sign-out (hooks/useCacheUserScope) and after a crash (lib/crashRecovery), see lib/offlineGamesClear.
 */

function read(userId: string): OfflineGame[] {
  try {
    const raw = deviceStore()?.getItem(OFFLINE_GAMES_KEY)
    return raw ? usableOfflineGames(JSON.parse(raw), userId)?.games ?? [] : []
  } catch {
    return []
  }
}

function write(userId: string, games: OfflineGame[]): void {
  try {
    const store = deviceStore()
    if (games.length === 0) store?.removeItem(OFFLINE_GAMES_KEY)
    else store?.setItem(OFFLINE_GAMES_KEY, packOfflineGames(userId, games))
  } catch { /* full or private mode: the game just won't open offline */ }
}

export function offlineGames(userId: string): OfflineGame[] {
  return read(userId)
}

export function offlineGame(userId: string, eventId: string): OfflineGame | null {
  return read(userId).find(g => g.event.id === eventId) ?? null
}

export function saveOfflineGames(userId: string, fresh: OfflineGame[], now = Date.now()): void {
  if (fresh.length > 0) write(userId, mergeOfflineGames(read(userId), fresh, now))
}

/** The viewer left it, was removed, or it's gone. */
export function forgetOfflineGame(userId: string, eventId: string): void {
  const games = read(userId)
  if (games.some(g => g.event.id === eventId)) write(userId, games.filter(g => g.event.id !== eventId))
}
