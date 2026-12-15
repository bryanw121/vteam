import { STALE } from '../constants/cache'
import { useSession } from '../contexts/session'
import { fetchEventHistoryPage } from './history/api'
import { usePagedQuery } from './usePagedQuery'
import { eventHistoryKey } from './useUpcomingHosted'
import type { PastEventsKind } from '../types'

export { eventHistoryKey, useUpcomingHosted } from './useUpcomingHosted'

/** Past attended or hosted games, a page at a time; idle for guests or when `enabled` is false. */
export function useEventHistory(kind: PastEventsKind, opts?: { enabled?: boolean }) {
  const { userId } = useSession()
  return usePagedQuery(
    eventHistoryKey(kind, userId),
    cursor => fetchEventHistoryPage(kind, userId as string, cursor),
    e => e.id,
    { staleMs: STALE.feed, enabled: !!userId && (opts?.enabled ?? true) },
  )
}
