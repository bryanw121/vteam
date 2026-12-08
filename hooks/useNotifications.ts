import { useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { getQueryData, setQueryData, useQuery } from '../lib/query'
import { useSession } from '../contexts/session'
import { STALE } from '../constants'
import { usePagedQuery } from './usePagedQuery'
import { fetchInboxPage, fetchUnreadCount, inboxKey, markPageRead, unreadKey } from './notifications/inbox'
import type { Notification, NotificationItem, Page } from '../types'
import { clearReadPushes } from '../lib/appBadge'
import { groupNotifications } from '../utils/notificationGroups'

type UseNotificationsOptions = {
  /** When false (the Events bell before its popup opens), only the unread count is read. Default true. */
  fetchListOnMount?: boolean
}

/**
 * The viewer's notifications on lib/query (Dec 3 2026; before, each caller kept its own copy in
 * component state, every inbox open started empty and read 80 rows twice). The list is cursor-paged
 * (`usePagedQuery`, 20 a page, `loadMore`) and shared by the inbox and the bell's popup; the unread
 * count is one cached read for every badge. Marking read updates both caches at once and puts them
 * back if the server refuses.
 */
export function useNotifications(opts: UseNotificationsOptions = {}) {
  const listEnabled = opts.fetchListOnMount !== false
  const { userId } = useSession()
  const listKey = inboxKey(userId)
  const countKey = unreadKey(userId)

  const list = usePagedQuery<Notification>(listKey, fetchInboxPage, n => n.id, {
    staleMs: STALE.notifications,
    enabled: !!userId && listEnabled,
  })
  const unread = useQuery<number>(countKey, fetchUnreadCount, { staleMs: STALE.notifications, enabled: !!userId })

  const notifications: NotificationItem[] = useMemo(() => (userId ? groupNotifications(list.items) : []), [list.items, userId])

  const { refetch: refetchList } = list
  const { refetch: refetchCount } = unread
  /** `force` for explicit asks (pull to refresh, opening the bell); otherwise only what is stale. */
  const refetch = useCallback(async (force = false) => {
    if (!userId) return
    await Promise.all([refetchList({ force }), refetchCount({ force })])
  }, [userId, refetchList, refetchCount])

  const refreshUnread = useCallback(async () => { await refetchCount({ force: true }) }, [refetchCount])

  /** Optimistic: mark in both caches, call the server, put both back and rethrow if it refuses. */
  const markWith = useCallback(async (ids: ReadonlySet<string> | null, call: () => Promise<unknown>) => {
    if (!listKey || !countKey) return
    const prevPage = getQueryData<Page<Notification>>(listKey)
    const prevCount = getQueryData<number>(countKey)
    const { page, newlyRead } = markPageRead(prevPage, ids, new Date().toISOString())
    if (page && page !== prevPage) setQueryData(listKey, page)
    if (prevCount !== undefined) setQueryData(countKey, ids ? Math.max(0, prevCount - newlyRead) : 0)
    try {
      await call()
    } catch (e) {
      if (prevPage) setQueryData(listKey, prevPage)
      if (prevCount !== undefined) setQueryData(countKey, prevCount)
      throw e
    }
    // What was read leaves Notification Center too.
    void clearReadPushes({ notificationIds: ids })
    // The server's count, in case rows outside the loaded pages changed too.
    void refetchCount({ force: true })
  }, [listKey, countKey, refetchCount])

  const markRead = useCallback(async (id: string, groupIds?: string[]) => {
    // A row collapsed client-side stands for several: mark them all.
    const ids = groupIds?.length ? groupIds : [id]
    await markWith(new Set(ids), async () => {
      const results = await Promise.all(ids.map(nid => supabase.rpc('mark_notification_read', { p_notification_id: nid })))
      const rpcErr = results.find(r => r.error)?.error
      if (rpcErr) throw rpcErr
    })
  }, [markWith])

  const markAllRead = useCallback(async () => {
    await markWith(null, async () => {
      const { error } = await supabase.rpc('mark_all_notifications_read')
      if (error) throw error
    })
  }, [markWith])

  return {
    notifications,
    unreadCount: userId ? unread.data ?? 0 : 0,
    /** Nothing to show yet and the first page is on its way. */
    loading: !!userId && listEnabled && list.isLoading,
    /** The first page has arrived at least once (cached rows can show). */
    ready: !userId || list.ready,
    error: list.error,
    hasMore: list.hasMore,
    loadMore: list.loadMore,
    loadingMore: list.loadingMore,
    refetch,
    refreshUnread,
    markRead,
    markAllRead,
  }
}
