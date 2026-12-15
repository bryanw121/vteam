import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants/cache'
import { useSession } from '../contexts/session'
import { fetchUpcomingHosted } from './profile/api'
import type { EventHistoryKind } from '../types'

// Its own file, apart from useEventHistory: Settings → Hosting and → History are separate lazy
// chunks, and a module both import moves into the shared first-load bundle (with the paging code).

export const eventHistoryKey = (kind: EventHistoryKind, userId: string | null) => queryKey('history', kind, userId)

/** Upcoming hosted games (Settings → Hosting). */
export function useUpcomingHosted() {
  const { userId } = useSession()
  return useQuery(eventHistoryKey('hosted-upcoming', userId), () => fetchUpcomingHosted(userId as string), {
    staleMs: STALE.feed,
    enabled: !!userId,
  })
}
