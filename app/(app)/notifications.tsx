import React, { useCallback, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { FlatList, TouchableOpacity, View } from 'react-native'
import { Text } from '../../components/ui/Text'
import { RefreshControl } from '../../components/RefreshControl'
import { useRouter } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useNotifications } from '../../hooks/useNotifications'
import { shared, theme } from '../../constants'
import { routes, isAppPath, toRoute } from '../../utils/routes'
import { formatShortTime } from '../../utils/notificationUtils'
import type { NotificationItem } from '../../types'
import { NotificationCheerChips } from '../../components/NotificationCheerChips'
import { inboxBody } from '../../utils/notificationGroups'
import { ScreenHeader, ScreenState } from '../../components/ui'
import { LoadMore } from '../../components/ui/LoadMore'
import { NOTIFICATIONS_LOAD_FAILED } from '../../constants/copy'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { navigateBack } from '../../lib/backNav'

export default function NotificationsScreen() {
  const router = useRouter()
  const { notifications, loading, ready, error, refetch, markRead, markAllRead, hasMore, loadMore, loadingMore } = useNotifications()
  const [refreshing, setRefreshing] = useState(false)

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
        router.push(toRoute(path))
        return
      }
      if (item.data?.event_id) {
        router.push(routes.event(item.data.event_id))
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
        kicker="Inbox"
        title="Notifications"
        safeTop
        onBack={() => (navigateBack(router, routes.app()))}
        right={(
          <TouchableOpacity
            onPress={() => void handleMarkAll()}
            style={shared.headerTextAction}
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
        <FlatList
          data={notifications}
          keyExtractor={item => item.id}
          style={{ flex: 1, width: '100%' }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void pullToRefresh()} tintColor={theme.colors.primary} />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={<LoadMore hasMore={hasMore} loading={loadingMore} onPress={loadMore} />}
          contentContainerStyle={{
            padding: theme.spacing.lg,
            paddingBottom: theme.spacing.xl,
            flexGrow: 1,
          }}
          renderItem={({ item }) => {
            const isBadge = item.notification_type === 'badge_earned'
            return (
              <TouchableOpacity
                onPress={() => void openItem(item)}
                style={{
                  // Read rows sit on the page colour instead of fading, so their text keeps its contrast
                  backgroundColor: isBadge ? theme.colors.accent + '22' : item.read_at ? theme.colors.background : theme.colors.card,
                  borderRadius: theme.radius.md,
                  borderWidth: 1,
                  borderColor: isBadge ? theme.colors.medalGold : theme.colors.border,
                  padding: theme.spacing.md,
                  marginBottom: theme.spacing.sm,
                  overflow: 'hidden',
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: theme.spacing.sm,
                }}
              >
                {isBadge && (
                  <Ionicons name="ribbon-outline" size={20} color={theme.colors.medalGold} style={{ marginTop: 1 }} />
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text }} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text
                    style={{
                      fontSize: theme.font.size.sm,
                      color: theme.colors.subtextStrong,
                      marginTop: theme.spacing.xs,
                      lineHeight: 20,
                    }}
                    numberOfLines={3}
                  >
                    {inboxBody(item)}
                  </Text>
                  <NotificationCheerChips data={item.data} />
                  <Text style={[shared.captionStrong, { marginTop: theme.spacing.sm }]}>
                    {formatShortTime(item.created_at)}
                  </Text>
                </View>
              </TouchableOpacity>
            )
          }}
        />
      </ScreenState>
    </View>
  )
}

