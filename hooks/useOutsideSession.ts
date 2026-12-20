import { useMemo } from 'react'
import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants'
import { fetchOutsideSession } from './programs/api'
import { outsideSessionLookup } from './programs/rules'
import type { ExternalSession, OutsideSessionLookup } from '../types'

/**
 * The outside session a `?session=<id>` link names (#348): from the loaded feed when it's
 * there, else one read by id (anon SELECT; a session outside the loaded months, a guest's
 * first visit). `missing` once the read found nothing, or found a past or cancelled one.
 */
export function useOutsideSession(id: string, loaded: readonly ExternalSession[]): OutsideSessionLookup {
  const fromFeed = useMemo(() => (id ? loaded.find(s => s.id === id) ?? null : null), [id, loaded])
  const { data, isLoading, error } = useQuery<ExternalSession | null>(
    id && !fromFeed ? queryKey('outsideSession', id) : null,
    () => fetchOutsideSession(id),
    { staleMs: STALE.detail },
  )
  const settled = !isLoading && (data !== undefined || !!error)
  return outsideSessionLookup(id, fromFeed, { data, settled }, Date.now())
}
