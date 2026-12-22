import React, { useCallback, useMemo, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { SectionList, TouchableOpacity, View } from 'react-native'
import { NotificationRow } from '../../components/notifications/NotificationRow'
import { NotificationSectionHeader } from '../../components/notifications/NotificationSectionHeader'
import { inboxSections } from '../../utils/notificationUtils'
import { Text } from '../../components/ui/Text'
import { RefreshControl } from '../../components/RefreshControl'
import { useRouter } from 'expo-router'
import { useNotifications } from '../../hooks/useNotifications'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import { shared, theme } from '../../constants'
import { routes, isAppPath, toRoute } from '../../utils/routes'
import { openTab } from '../../lib/openTab'
import type { NotificationItem } from '../../types'
import { ScreenHeader, ScreenState } from '../../components/ui'
import { LoadMore } from '../../components/ui/LoadMore'
import { NOTIFICATIONS_LOAD_FAILED } from '../../constants/copy'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { navigateBack } from '../../lib/backNav'
import { openPage } from '../../lib/openPage'

export default function NotificationsScreen() {
  const router = useRouter()
  const { notifications, loading, ready, error, refetch, markRead, markAllRead, hasMore, loadMore, loadingMore } = useNotifications()
  const offline = useNeedsConnection()
  const [refreshing, setRefreshing] = useState(false)
  // Day sections (#692) from every loaded page at once, so a page boundary never repeats a header.
  const sections = useMemo(() => inboxSections(notifications), [notifications])

  // Coming back to the inbox shows the cached rows at once and reads again only when they are stale
  // (Dec 3 2026: every open used to start empty and read the list twice).
  useFocusEffect(
    useCallback(() => {
      void refetch()
    }, [refetch]),
  )

  const pullToRefresh = useCallback(async () => {
    setRefreshing(true)
    try { await refetch(true) } finally { setRefreshing(false) }
  }, [refetch])

  const openItem = useCallback(
    async (item: NotificationItem) => {
      try {
        if (!item.read_at) await markRead(item.id, item.groupIds)
      } catch {
        /* still navigate */
      }
      if (item.notification_type === 'new_game') {
        const source = (item.data as { source?: unknown } | null)?.source
        track(ANALYTICS_EVENTS.gameAlertOpened, { source: source === 'club' || source === 'host' ? source : 'unknown', via: 'inbox' })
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

  const handleMarkAll = useCallback(async () => {
    try {
      await markAllRead()
    } catch {
      /* ignore */
    }
  }, [markAllRead])

  return (
    <View style={shared.screen}>
      <ScreenHeader
        title="Notifications"
        safeTop
        onBack={() => (navigateBack(router, routes.app()))}
        right={(
          <TouchableOpacity
            onPress={() => void handleMarkAll()}
            disabled={offline}
            style={[shared.headerTextAction, offline && shared.buttonDisabled]}
            accessibilityRole="button"
            testID="notifications-read-all"
          >
            <Text style={shared.headerTextActionLabel}>Read all</Text>
          </TouchableOpacity>
        )}
      />

      <ScreenState
        loading={loading}
        ready={ready}
        error={error ? NOTIFICATIONS_LOAD_FAILED : null}
        onRetry={() => void refetch(true)}
        empty={ready && notifications.length === 0}
        emptyIcon="notifications-off-outline"
        emptyTitle="No notifications yet"
        emptyBody="Cheers, game updates and messages from hosts show up here."
      >
        <SectionList
          sections={sections}
          keyExtractor={item => item.id}
          style={{ flex: 1, width: '100%' }}
          stickySectionHeadersEnabled={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void pullToRefresh()} tintColor={theme.colors.primary} />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={<LoadMore hasMore={hasMore} loading={loadingMore} onPress={loadMore} />}
          contentContainerStyle={{
            paddingHorizontal: theme.spacing.lg,
            paddingBottom: theme.spacing.xl,
            flexGrow: 1,
          }}
          renderSectionHeader={({ section }) => <NotificationSectionHeader section={section} first={section === sections[0]} />}
          renderItem={({ item }) => <NotificationRow item={item} onPress={i => void openItem(i)} />}
        />
      </ScreenState>
    </View>
  )
}

