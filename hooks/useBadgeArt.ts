import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants/cache'
import { fetchBadgeArt } from './profile/api'
import type { BadgeArtMap } from '../types'

const EMPTY: BadgeArtMap = {}

export function badgeArtKey(): string {
  return queryKey('badgeArt')
}

/**
 * Generated badge art (#10), the same for everyone (guests included). One
 * small query shared by every BadgeIcon through the lib/query cache. Until it
 * loads, or if it fails, the map is empty and badges show their built-in art.
 */
export function useBadgeArt(): BadgeArtMap {
  const { data } = useQuery<BadgeArtMap>(badgeArtKey(), fetchBadgeArt, { staleMs: STALE.badgeArt })
  return data ?? EMPTY
}
