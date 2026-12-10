import React, { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { RefreshControl } from '../../../../components/RefreshControl'
import { useFocusRefetch } from '../../../../lib/query'
import { useSession } from '../../../../contexts/session'
import { eventHistoryKey, useUpcomingHosted } from '../../../../hooks/useUpcomingHosted'
import { EventCard } from '../../../../components/EventCard'
import { DayHeader, EmptyState, ScreenState } from '../../../../components/ui'
import { shared, theme } from '../../../../constants'
import { HISTORY_LOAD_ERROR } from '../../../../constants/copy'
import { dayLabel, groupByDay } from '../../../../utils'
import { cityToday } from '../../../../utils/cityTime'
import { routes } from '../../../../utils/routes'

/** Games I host: your upcoming games, under the Events feed's day headers (#659). */
export default function ProfileHostedEventsScreen() {
  const router = useRouter()
  const { userId } = useSession()
  const hosted = useUpcomingHosted()
  useFocusRefetch(eventHistoryKey('hosted-upcoming', userId))
  const [refreshing, setRefreshing] = useState(false)
  const days = groupByDay(hosted.data ?? [])
  const today = cityToday()

  async function handleRefresh() {
    setRefreshing(true)
    try {
      await hosted.refetch({ force: true })
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <View style={shared.screen}>
      <ScreenState
        loading={hosted.isLoading}
        ready={hosted.data !== undefined}
        error={hosted.error ? HISTORY_LOAD_ERROR : null}
        onRetry={() => void hosted.refetch({ force: true })}
      >
        <ScrollView
          contentContainerStyle={shared.scrollContentSubpage}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={theme.colors.primary} />
          }
        >
          {days.length === 0 ? (
            <EmptyState
              title="No upcoming games you host"
              actionLabel="Host a game"
              onAction={() => router.push(routes.host())}
              testID="hosted-empty"
            />
          ) : (
            days.map(day => (
              <View key={day.date}>
                <DayHeader label={dayLabel(day.date, today)} count={day.items.length} testID={`hosted-day-${day.date}`} />
                <View>
                  {day.items.map(event => (
                    <EventCard key={event.id} event={event} currentUserId={userId} from="/settings/hosted" underDayHeader />
                  ))}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      </ScreenState>
    </View>
  )
}
