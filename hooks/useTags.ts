import { queryKey, useQuery } from '../lib/query'
import type { QueryResult } from '../lib/query'
import { fetchTags } from './host/api'
import { STALE } from '../constants/cache'
import type { Tag } from '../types'

/** Cache key of the (global, near-static) tag list. */
export const TAGS_KEY = queryKey('tags')

/**
 * The event tags (event type, skill level, ...). One cache entry shared by the
 * host form and anything else that lists tags; the table changes so rarely that
 * it stays fresh for ten minutes.
 */
export function useTags(opts?: { enabled?: boolean }): QueryResult<Tag[]> {
  return useQuery<Tag[]>(TAGS_KEY, fetchTags, { staleMs: STALE.tags, enabled: opts?.enabled })
}
