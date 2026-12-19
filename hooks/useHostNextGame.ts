import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants'
import { fetchHostNextGame } from './event/actions/api'
import type { EventWithDetails } from '../types'

/** The host's soonest upcoming, uncancelled game (#227), for a finished game's page. Guests too. */
export function useHostNextGame(hostId: string | null, enabled: boolean) {
  return useQuery<EventWithDetails | null>(
    enabled && hostId ? queryKey('event', 'hostNext', hostId) : null,
    () => fetchHostNextGame(hostId as string),
    { staleMs: STALE.feed },
  )
}
