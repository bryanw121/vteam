import { useCallback, useRef, useState } from 'react'
import { getQueryData, setQueryData, useQuery, type QueryOptions } from '../lib/query'
import { joinPages } from '../utils/cursor'
import type { Page, PagedResult } from '../types'

/**
 * A long list read a page at a time with a cursor (`utils/cursor.ts`), on top of `useQuery`:
 * one cache entry holds every page loaded so far ({ items, next }), so the list survives
 * leaving the screen like any other read.
 *
 * - `fetchPage(null)` reads the first page; `fetchPage(next)` the one after.
 * - `loadMore()` appends the next page (one at a time; a no-op without one).
 * - A refetch (focus, pull to refresh, invalidate) reads the first page again and keeps the
 *   rows already loaded below it, so a refresh never throws away someone's scroll.
 * - Rows are joined by `idOf`, so a row that moved between pages shows once.
 */
export function usePagedQuery<T>(
  key: string | null,
  fetchPage: (cursor: string | null) => Promise<Page<T>>,
  idOf: (row: T) => string,
  opts?: QueryOptions,
): PagedResult<T> {
  const fetchRef = useRef(fetchPage)
  fetchRef.current = fetchPage
  const idRef = useRef(idOf)
  idRef.current = idOf

  const q = useQuery<Page<T>>(
    key,
    async () => {
      const first = await fetchRef.current(null)
      const prev = key ? getQueryData<Page<T>>(key) : undefined
      // Nothing loaded past the first page: the fresh first page is the whole list.
      if (!prev || prev.items.length <= first.items.length) return first
      return { items: joinPages([first.items, prev.items], idRef.current), next: prev.next }
    },
    opts,
  )

  const [loadingMore, setLoadingMore] = useState(false)
  const busy = useRef(false)
  const next = q.data?.next ?? null

  const loadMore = useCallback(() => {
    if (!key || !next || busy.current) return
    busy.current = true
    setLoadingMore(true)
    fetchRef.current(next)
      .then(page => {
        const prev = getQueryData<Page<T>>(key)
        // A refetch replaced the list meanwhile, or this page was already added: leave it.
        if (!prev || prev.next !== next) return
        setQueryData<Page<T>>(key, { items: joinPages([prev.items, page.items], idRef.current), next: page.next })
      })
      .catch(() => { /* the list keeps what it has; the next scroll tries again */ })
      .finally(() => {
        busy.current = false
        setLoadingMore(false)
      })
  }, [key, next])

  const { refetch } = q
  return {
    items: q.data?.items ?? [],
    hasMore: next !== null,
    loadMore,
    loadingMore,
    isLoading: q.isLoading,
    ready: q.data !== undefined,
    error: q.error,
    refetch: useCallback(async (o?: { force?: boolean }) => { await refetch(o) }, [refetch]),
  }
}
