import { queryKey, useQuery } from '../../lib/query'
import { STALE } from '../../constants'
import { fetchMyTeamSpot } from './actions/api'

/**
 * Whether the viewer is on someone's Team pass in this game (Dec 5 2026), and whose: read only
 * while they're in, for the leave sheet ("your spot goes back to Bryan's team").
 */
export function useMyTeamSpot(eventId: string, userId: string | null, attending: boolean): string | null {
  const q = useQuery(
    userId && attending ? queryKey('event', eventId, 'myTeamSpot', userId) : null,
    () => fetchMyTeamSpot(eventId, userId as string),
    { staleMs: STALE.detail },
  )
  return q.data ?? null
}
