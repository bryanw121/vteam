import React, { Suspense, lazy, useState } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { theme } from '../../constants'
import { FEED_DAY_COPY } from '../../constants/copy'
import { formatDate } from '../../utils/dateFormat'
import { hitSquare, hitV } from '../../utils/hitArea'
import type { FeedDayPillProps } from '../../types'

const FeedDaySheet = lazy(() => import('./FeedDaySheet'))

const PILL_HIT = hitV(36)
const CLEAR_HIT = hitSquare(24)

/** "Sat, Dec 12" for a picked day. */
export function dayPillLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return formatDate(new Date(y, m - 1, d), { weekday: 'short', month: 'short', day: 'numeric' }) // wall clock: built from a date key
}

/**
 * The Events header's day pill (Dec 4 2026, replacing the time-of-day "When" pill, whose choices
 * moved to the Filter sheet): "Any day" opens a calendar of the feed's window; a picked day shows
 * as "Sat, Dec 12 ✕", and ✕ goes back to today.
 */
export function FeedDayPill({ today, selectedDate, markedDates, onSelect }: FeedDayPillProps) {
  const [open, setOpen] = useState(false)
  const picked = selectedDate !== today
  const label = picked ? dayPillLabel(selectedDate) : FEED_DAY_COPY.any
  return (
    <>
      <View style={[styles.pill, picked && styles.pillActive]}>
        <TouchableOpacity
          onPress={() => setOpen(true)}
          style={PILL_HIT}
          accessibilityRole="button"
          accessibilityLabel={`${FEED_DAY_COPY.sheetTitle}: ${label}`}
          testID="day-pill"
        >
          <View style={styles.open}>
            <Ionicons name="calendar-outline" size={15} color={picked ? theme.colors.white : theme.colors.primaryText} />
            <Text style={[styles.pillText, picked && styles.pillTextActive]} numberOfLines={1}>{label}</Text>
            {!picked && <Ionicons name="chevron-down" size={14} color={theme.colors.subtext} />}
          </View>
        </TouchableOpacity>
        {picked && (
          <TouchableOpacity
            onPress={() => onSelect(today)}
            style={CLEAR_HIT}
            accessibilityRole="button"
            accessibilityLabel={FEED_DAY_COPY.clear}
            testID="day-pill-clear"
          >
            <View style={styles.clear}>
              <Ionicons name="close" size={14} color={theme.colors.white} />
            </View>
          </TouchableOpacity>
        )}
      </View>
      {open ? (
        <Suspense fallback={null}>
          <FeedDaySheet
            visible={open}
            today={today}
            selectedDate={selectedDate}
            markedDates={markedDates}
            onSelect={date => { onSelect(date); setOpen(false) }}
            onDismiss={() => setOpen(false)}
          />
        </Suspense>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.card,
  },
  pillActive: { backgroundColor: theme.colors.primary },
  open: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 6 },
  pillText: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.sm,
    color: theme.colors.text,
    maxWidth: 140,
  },
  pillTextActive: { color: theme.colors.white },
  clear: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primaryDark,
  },
})
