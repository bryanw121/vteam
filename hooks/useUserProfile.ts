import { prefetchQuery, queryKey, useQuery } from '../lib/query'
import { intentPrefetchProps } from '../lib/prefetchIntent'
import { STALE } from '../constants/cache'
import { fetchUserProfile } from './profile/api'

export const userProfileKey = (id: string | null | undefined) => queryKey('user', id)

/** Cached per player: going back to a profile, or opening it twice, paints at once. */
export function useUserProfile(id: string | null | undefined) {
  return useQuery(userProfileKey(id), () => fetchUserProfile(id as string), {
    staleMs: STALE.profile,
    enabled: !!id,
  })
}

/** Start loading a profile before navigating to it (no-op when fresh). */
export function prefetchUserProfile(id: string): void {
  void prefetchQuery(userProfileKey(id), () => fetchUserProfile(id), { staleMs: STALE.profile })
}

/** Props for a touchable that opens a profile: prefetch on press intent / hover (lib/prefetchIntent). */
export function profilePrefetchProps(id: string): object {
  return intentPrefetchProps(() => prefetchUserProfile(id))
}
