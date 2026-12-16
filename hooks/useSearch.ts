import { useEffect, useState } from 'react'
import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants'
import { useSession } from '../contexts/session'
import { isSearchable, normalizeSearchQuery } from '../utils/search'
import { fetchSearch } from './search/api'
import type { SearchScope } from '../types'

/** Wait this long after the last keystroke before searching. */
export const SEARCH_DEBOUNCE_MS = 250

/** `value`, once it has stopped changing for `ms`. */
export function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return settled
}

/**
 * Search (#176): games (vteam and other venues), hosts with upcoming games and
 * clubs for `q`, and, signed in, players by name (#730), through `hooks/search/api.ts`.
 * Leagues and tournaments come from `useExternalPrograms` on the screen. Runs once `q` has settled for 250 ms and has 2+ characters.
 */
export function useSearch(rawQuery: string, scope: SearchScope, region: string) {
  const { userId } = useSession()
  const q = useDebounced(normalizeSearchQuery(rawQuery), SEARCH_DEBOUNCE_MS)
  const effectiveScope: SearchScope = userId ? scope : 'upcoming'
  const enabled = isSearchable(q)
  const query = useQuery(
    enabled ? queryKey('search', effectiveScope, region, userId ?? '_', q.toLowerCase()) : null,
    () => fetchSearch(q, effectiveScope, region, userId),
    { staleMs: STALE.feed },
  )
  return { ...query, q, enabled, settling: normalizeSearchQuery(rawQuery) !== q }
}
