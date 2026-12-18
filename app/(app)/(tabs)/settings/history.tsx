import React, { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { RefreshControl } from '../../../../components/RefreshControl'
import { useFocusRefetch } from '../../../../lib/query'
import { useSession } from '../../../../contexts/session'
import { eventHistoryKey, useEventHistory } from '../../../../hooks/useEventHistory'
import { useUrlParam } from '../../../../hooks/useUrlParam'
import { Chip, DayHeader, EmptyState, ScreenState } from '../../../../components/ui'
// Imported directly, not from the ui index: the index is on every first load (budget).
import { LoadMore } from '../../../../components/ui/LoadMore'
import { HISTORY_LOAD_ERROR } from '../../../../constants/copy'
import { EventCard } from '../../../../components/EventCard'
import { shared } from '../../../../constants'
import { theme } from '../../../../constants/theme'
import { dayLabel, groupByDay } from '../../../../utils'
import { cityToday } from '../../../../utils/cityTime'
import { VIEW } from '../../../../utils/urlViews'
import { routes } from '../../../../utils/routes'
import { openTab } from '../../../../lib/openTab'

/**
 * Games I played: the games you went to, or hosted, newest first, under the same day headers as
 * the Events feed (#659). The Attended / Hosted choice is in the address (`?filter=hosted`).
 */
export default function ProfileHistoryScreen() {
  const router = useRouter()
  const { userId } = useSession()
  const [historyFilter, setHistoryFilter] = useUrlParam('filter', VIEW.history.filter)
  const attended = useEventHistory('attended')
  // Hosted loads the first time its tab is opened, then stays cached.
  const hosted = useEventHistory('hosted-past', { enabled: historyFilter === 'hosted' })
  const active = historyFilter === 'attended' ? attended : hosted
  useFocusRefetch(eventHistoryKey(historyFilter === 'attended' ? 'attended' : 'hosted-past', userId))
  const [refreshing, setRefreshing] = useState(false)

  async function handleRefresh() {
    setRefreshing(true)
    try {
      await active.refetch({ force: true })
    } finally {
      setRefreshing(false)
    }
  }

  const today = cityToday()
  const days = groupByDay(active.items)

  return (
    <View style={shared.screen}>
      <ScrollView
        contentContainerStyle={shared.scrollContentSubpage}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.colors.primary} />}
        scrollEventThrottle={200}
        onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
          // The next page before the bottom is reached (cursor pages, usePagedQuery).
          if (contentSize.height - contentOffset.y - layoutMeasurement.height < 600) active.loadMore()
        }}
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
          <Chip label="Attended" role="radio" active={historyFilter === 'attended'} onPress={() => setHistoryFilter('attended')} testID="history-filter-attended" />
          <Chip label="Hosted" role="radio" active={historyFilter === 'hosted'} onPress={() => setHistoryFilter('hosted')} testID="history-filter-hosted" />
        </View>

        <ScreenState
          loading={active.isLoading}
          ready={active.ready}
          error={active.error ? HISTORY_LOAD_ERROR : null}
          onRetry={() => void active.refetch({ force: true })}
        >
          {days.length === 0 ? (
            <EmptyState
              icon="time-outline"
              title={historyFilter === 'attended' ? 'No games yet' : 'No games hosted yet'}
              actionLabel={historyFilter === 'attended' ? 'Find a game' : 'Host a game'}
              onAction={() => openTab(router, historyFilter === 'attended' ? routes.events() : routes.host(), 'push')}
              testID="history-empty"
            />
          ) : (
            <>
              {days.map(day => (
                <View key={day.date}>
                  <DayHeader label={dayLabel(day.date, today)} testID={`history-day-${day.date}`} />
                  <View>
                    {day.items.map(event => (
                      <EventCard
                        key={event.id}
                        event={event}
                        currentUserId={userId}
                        from={`/settings/history?filter=${historyFilter}`}
                        underDayHeader
                        viewerWent={historyFilter === 'attended'}
                      />
                    ))}
                  </View>
                </View>
              ))}
              <LoadMore hasMore={active.hasMore} loading={active.loadingMore} onPress={active.loadMore} />
            </>
          )}
        </ScreenState>
      </ScrollView>
    </View>
  )
}
