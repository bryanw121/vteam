import { queryKey, useQuery } from '../lib/query'
import type { QueryResult } from '../lib/query'
import { STALE } from '../constants/cache'
import { useSession } from '../contexts/session'
import { fetchClubDetail, fetchClubPosts } from './club/api'
import type { ClubDetailData, ClubPostsData } from '../types'

/** Cache key of a club page's header + events for one viewer (guests share `_`). */
export function clubDetailKey(clubId: string, userId: string | null): string {
  return queryKey('club', clubId, 'detail', userId)
}

/** Cache key of a club's updates feed for one viewer. */
export function clubPostsKey(clubId: string, userId: string): string {
  return queryKey('club', clubId, 'posts', userId)
}

/**
 * A club page's header, events and counts. Runs alongside `useClubPosts` (a
 * separate cache entry) so the two requests overlap on a cold open.
 */
export function useClubDetail(clubId: string): QueryResult<ClubDetailData> {
  const { userId, loading } = useSession()
  return useQuery<ClubDetailData>(
    clubDetailKey(clubId, userId),
    () => fetchClubDetail(clubId, userId),
    { staleMs: STALE.detail, enabled: !loading },
  )
}

/** A club's updates feed; idle for guests. Refetch it alone after a like or comment. */
export function useClubPosts(clubId: string): QueryResult<ClubPostsData> {
  const { userId, loading } = useSession()
  return useQuery<ClubPostsData>(
    userId ? clubPostsKey(clubId, userId) : null,
    () => fetchClubPosts(clubId, userId as string),
    { staleMs: STALE.detail, enabled: !loading && userId !== null },
  )
}
