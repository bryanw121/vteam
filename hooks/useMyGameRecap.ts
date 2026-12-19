import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants'
import { fetchMyGameRecap } from './event/actions/api'
import type { MyGameRecap } from '../types'

/**
 * "Your game" (#227) for a finished game the viewer played: points paid for it
 * (own `point_events` rows only), cheers received at it, and games played this
 * year. Three small reads in parallel, only when `enabled`.
 */
export function useMyGameRecap(eventId: string, userId: string | null, eventDate: string | null, enabled: boolean) {
  return useQuery<MyGameRecap>(
    enabled && userId && eventDate ? queryKey('event', eventId, 'recap', userId) : null,
    () => fetchMyGameRecap(eventId, userId as string, eventDate as string),
    { staleMs: STALE.detail },
  )
}
