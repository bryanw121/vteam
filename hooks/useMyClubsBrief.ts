import { fetchMyClubsBrief } from './club/api'
import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants'
import type { ClubBrief } from '../types'

/**
 * The viewer's clubs, name and picture only, for the desktop left rail (Dec 2 2026).
 * One read, wide web only (the rail isn't drawn on phones), under the `clubs` prefix
 * so joining or leaving a club refreshes it.
 */
export function useMyClubsBrief(userId: string | null, enabled: boolean): ClubBrief[] {
  const { data } = useQuery<ClubBrief[]>(
    queryKey('clubs', 'mine-brief', userId),
    () => fetchMyClubsBrief(userId as string),
    { staleMs: STALE.feed, enabled: enabled && !!userId },
  )
  return data ?? []
}
