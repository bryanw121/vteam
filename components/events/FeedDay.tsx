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

/** "Thu, Dec 10 – Sun, Dec 13" for a picked range. */
export function rangePillLabel(from: string, to: string): string {
  return `${dayPillLabel(from)} – ${dayPillLabel(to)}`
}

/** "Sat, Dec 12" for a picked day. */
export function dayPillLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return formatDate(new Date(y, m - 1, d), { weekday: 'short', month: 'short', day: 'numeric' }) // wall clock: built from a date key
}

/**
 * The Events header's day pill (Dec 4 2026): "Any day" opens a calendar of the feed's window, where
 * a start day and an end day pick a range, like Google Flights (Dec 7 2026). A picked day shows as
 * "Sat, Dec 12 ✕", a range as "Thu, Dec 10 – Sun, Dec 13 ✕", and ✕ goes back to any day.
 */
export function FeedDayPill({ today, selectedDate, rangeEnd, markedDates, onSelect, onSelectRange }: FeedDayPillProps) {
  const [open, setOpen] = useState(false)
  const picked = selectedDate !== today || !!rangeEnd
  const label = rangeEnd ? rangePillLabel(selectedDate, rangeEnd) : picked ? dayPillLabel(selectedDate) : FEED_DAY_COPY.any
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
            rangeEnd={rangeEnd}
            markedDates={markedDates}
            onSelect={date => { onSelect(date); setOpen(false) }}
            onSelectRange={(from, to) => { onSelectRange(from, to); setOpen(false) }}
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
    maxWidth: 220,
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
