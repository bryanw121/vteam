import { useEffect } from 'react'
import { isServerDown } from '../lib/serverHealth'
import { parseEventDate } from '../utils/eventDate'
import type { MyUpcomingEvent } from '../types'

/** After the first screen has settled: this is for later, so it never competes with what's on screen. */
export const KEEP_GAMES_WAIT_MS = 12_000
/** Same as OFFLINE_AHEAD_MS (utils/offlineGames), which stays out of the web's first load. */
const AHEAD_MS = 14 * 24 * 60 * 60 * 1000
const MAX_GAMES = 20

/**
 * Keep the pages of the viewer's coming games on the device (#556), so they open in a gym with no
 * signal even if the player never opened them before, and then their tournaments. The work (`keepForOffline`) comes from the event
 * page's own chunk: a chunk of its own would share modules with that one, and what two lazy chunks
 * share goes into the web's first load.
 */
export function useKeepMyGames(mine: MyUpcomingEvent[], userId: string | null): void {
  const until = new Date(Date.now() + AHEAD_MS)
  const ids = mine.filter(m => until > parseEventDate(m.event.event_date)).slice(0, MAX_GAMES).map(m => m.event.id).join(',')
  useEffect(() => {
    if (!userId) return
    const timer = setTimeout(() => {
      if (isServerDown()) return
      import('../components/event/EventDetailScreen')
        .then(m => m.keepForOffline(userId, ids ? ids.split(',') : []))
        .catch(() => { /* next time */ })
    }, KEEP_GAMES_WAIT_MS)
    return () => clearTimeout(timer)
  }, [ids, userId])
}
