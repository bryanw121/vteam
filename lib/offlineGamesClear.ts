import { deviceStore } from './deviceStore'

export const OFFLINE_GAMES_KEY = 'vteam.offlineGames'

/** Delete the viewer's saved games. Apart from lib/offlineGames so the first load carries only this. */
export function clearOfflineGames(): void {
  try { deviceStore()?.removeItem(OFFLINE_GAMES_KEY) } catch { /* ignore */ }
}
