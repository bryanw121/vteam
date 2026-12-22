/**
 * The Events header's bell and its popup (#217 part 4): one hook so the button
 * in the header and the popup drawn over the screen share their open state.
 * Moved as is from the screen; `refetch` is for pull-to-refresh.
 */
import React, { useCallback, useState } from 'react'
import { Dimensions } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { IconButton } from '../components/ui'
import { NotificationPopup } from '../components/NotificationPopup'
import { useNotifications } from './useNotifications'
import { routes, isAppPath, toRoute } from '../utils/routes'
import { openTab } from '../lib/openTab'
import type { NotificationItem } from '../types'
import { openPage } from '../lib/openPage'

/**
 * `opensInbox` (phones: native, and web under the sidebar width; Dec 13 2026): the bell goes
 * straight to the full inbox, which has room to read, instead of a panel over the feed.
 * Wider screens keep the panel.
 */
export function useEventsNotifications({ opensInbox = false }: { opensInbox?: boolean } = {}) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [notifOpen, setNotifOpen] = useState(false)
  // The list is read once the popup opens; it is the same cached first page the inbox shows,
  // so See all paints at once (Dec 3 2026). Until then only the unread count is read.
  const {
    notifications: notifItems,
    unreadCount,
    refetch: refetchNotifs,
    markRead,
    markAllRead,
    loading: notifLoading,
  } = useNotifications({ fetchListOnMount: notifOpen })

  const openNotifItem = useCallback(
    async (item: NotificationItem) => {
      setNotifOpen(false)
      try {
        if (!item.read_at) await markRead(item.id, item.groupIds)
      } catch {
        /* ignore */
      }
      const path = item.data?.deep_link
      if (isAppPath(path)) {
        openTab(router, toRoute(path), 'push')
        return
      }
      if (item.data?.event_id) {
        openPage(router, routes.event(item.data.event_id))
      }
    },
    [markRead, router],
  )

  const toggleNotifPanel = useCallback(() => {
    if (opensInbox) {
      router.push(routes.notifications())
      return
    }
    setNotifOpen(o => {
      if (!o) void refetchNotifs(true)
      return !o
    })
  }, [opensInbox, refetchNotifs, router])

  const button = (
    <IconButton
      icon={notifOpen ? 'notifications' : 'notifications-outline'}
      label="Notifications"
      active={notifOpen}
      badge={unreadCount > 0}
      onPress={toggleNotifPanel}
    />
  )

  const popup = opensInbox ? null : (
    <NotificationPopup
      visible={notifOpen}
      items={notifItems}
      loading={notifLoading}
      unreadCount={unreadCount}
      insetTop={insets.top}
      // Read at render (the popup only matters while open) instead of
      // subscribing the whole screen to every resize.
      windowWidth={Dimensions.get('window').width}
      onDismiss={() => setNotifOpen(false)}
      onOpenItem={openNotifItem}
      onMarkAllRead={() => void markAllRead()}
      onSeeAll={() => { setNotifOpen(false); router.push(routes.notifications()) }}
    />
  )

  return { button, popup, refetch: refetchNotifs }
}
