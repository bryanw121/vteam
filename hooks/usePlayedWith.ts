import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants/cache'
import { useSession } from '../contexts/session'
import { fetchPlayedWith } from './friends/api'
import { FRIENDS_PREFIX } from './useFriends'
import type { PlayedWithRow } from '../types'

/**
 * People the viewer played with (#442): one finished game's players, or the last 90 days.
 * Under the friends prefix, so every friend action refreshes it. Guests make no request.
 */
export function usePlayedWith(eventId?: string) {
  const { userId } = useSession()
  const key = userId ? queryKey(FRIENDS_PREFIX, 'played', userId, eventId ?? 'recent') : null
  const query = useQuery<PlayedWithRow[]>(key, () => fetchPlayedWith(eventId), { staleMs: STALE.friends })
  return { ...query, rows: query.data ?? [] }
}
