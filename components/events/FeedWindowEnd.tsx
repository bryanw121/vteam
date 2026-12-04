import React from 'react'
import { StyleSheet, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Hatch } from '../ui/Hatch'
import { theme } from '../../constants'
import { FEED_DAY_COPY } from '../../constants/copy'
import { dayPillLabel } from './FeedDay'

/**
 * The end of the Events feed when it has loaded through the window's last day (Dec 4 2026): the
 * same stripes as the days past the window on the calendars, so "nothing further" reads without
 * words. Screen readers hear the sentence.
 */
export function FeedWindowEnd({ lastDay }: { lastDay: string }) {
  return (
    <View
      style={styles.block}
      accessible
      accessibilityRole="image"
      accessibilityLabel={FEED_DAY_COPY.windowEnd(dayPillLabel(lastDay))}
      testID="feed-window-end"
    >
      <Hatch radius={theme.radius.lg} />
      <View style={styles.badge}>
        <Ionicons name="calendar-clear-outline" size={24} color={theme.colors.subtext} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  block: {
    height: 112,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.lg,
    borderRadius: theme.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.card,
    ...theme.shadow.card,
  },
})
