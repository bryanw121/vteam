import { queryKey, useQuery } from '../../lib/query'
import { STALE } from '../../constants/cache'
import { profileDisplayName } from '../../utils'
import { fetchClubMentionables } from './room/api'
import type { MentionUser } from '../../types'

const EMPTY: MentionUser[] = []

/** Cache key of a club's @mention candidates for one viewer (under `club`, so club changes invalidate it). */
export function clubMentionablesKey(clubId: string, viewerId: string | null): string {
  return queryKey('club', clubId, 'mentionables', viewerId)
}

/**
 * Who can be @mentioned in a club chat (#318): the club's members but the viewer.
 * Cached, so reopening a club chat shows suggestions at once (it used to read
 * `club_members` in an effect on every open). `null` club = not a club chat.
 */
export function useClubMentionables(clubId: string | null | undefined, viewerId: string | null): MentionUser[] {
  const { data } = useQuery<MentionUser[]>(
    clubId ? clubMentionablesKey(clubId, viewerId) : null,
    async () => (await fetchClubMentionables(clubId as string, viewerId))
      .map(p => ({ id: p.id, username: p.username, displayName: profileDisplayName(p) })),
    { staleMs: STALE.detail, enabled: !!clubId },
  )
  return data ?? EMPTY
}
