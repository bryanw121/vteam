import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants/cache'
import { useSession } from '../contexts/session'
import { fetchCheersSummary } from './profile/api'

export const cheersSummaryKey = (userId: string | null) => queryKey('cheersSummary', userId)

/** The signed-in viewer's cheers summary; idle for guests. */
export function useCheersSummary() {
  const { userId } = useSession()
  return useQuery(cheersSummaryKey(userId), () => fetchCheersSummary(userId as string), {
    staleMs: STALE.profile,
    enabled: !!userId,
  })
}
