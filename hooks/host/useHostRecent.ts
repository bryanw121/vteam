import { queryKey, useQuery } from '../../lib/query'
import { STALE } from '../../constants'
import { fetchHostRecent } from './api'
import type { HostRecent } from '../../types'

export const hostRecentKey = (userId: string) => queryKey('host', 'recent', userId)

/** The host's places and latest game, from one read: the Host sheet's Post again and the new game form. */
export function useHostRecent(userId: string | null, enabled = true) {
  return useQuery<HostRecent>(
    userId ? hostRecentKey(userId) : null,
    () => fetchHostRecent(userId as string),
    { staleMs: STALE.feed, enabled: !!userId && enabled },
  )
}
