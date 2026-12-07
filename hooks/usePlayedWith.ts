import { supabase } from '../lib/supabase'
import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants/cache'
import { useSession } from '../contexts/session'
import { FRIENDS_PREFIX } from './useFriends'
import type { PlayedWithRow } from '../types'

/**
 * People the viewer played with (#442): one finished game's players, or the last 90 days.
 * Under the friends prefix, so every friend action refreshes it. Guests make no request.
 */
export function usePlayedWith(eventId?: string) {
  const { userId } = useSession()
  const key = userId ? queryKey(FRIENDS_PREFIX, 'played', userId, eventId ?? 'recent') : null
  const query = useQuery<PlayedWithRow[]>(key, async () => {
    const { data, error } = await supabase.rpc('get_played_with' as never, (eventId ? { p_event_id: eventId, p_limit: 20 } : { p_days: 90, p_limit: 8 }) as never) // until types/database.ts is regenerated (#553)
    if (error) throw error
    return ((data ?? []) as Omit<PlayedWithRow, 'id'>[]).map(r => ({ ...r, id: r.user_id }))
  }, { staleMs: STALE.friends })
  return { ...query, rows: query.data ?? [] }
}
