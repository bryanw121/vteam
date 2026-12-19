import { deviceStore } from './deviceStore'

export const OFFLINE_GAMES_KEY = 'vteam.offlineGames'
export const OFFLINE_TOURNAMENTS_KEY = 'vteam.offlineTournaments'

/**
 * Delete the viewer's saved games and tournaments. Apart from lib/offlineGames and
 * lib/offlineTournaments so the first load carries only this.
 */
export function clearOfflineCopies(): void {
  try {
    [OFFLINE_GAMES_KEY, OFFLINE_TOURNAMENTS_KEY].forEach(key => deviceStore()?.removeItem(key))
  } catch { /* ignore */ }
}
