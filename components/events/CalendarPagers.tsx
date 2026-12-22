/**
 * The Events calendar (#217, moved out of the Events screen): the two-week day strip and the month grid.
 */
import React, { memo, useMemo } from 'react'
import { View, TouchableOpacity, ScrollView, StyleSheet } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { COMPACT_TEXT_SCALE, TITLE_TEXT_SCALE, theme } from '../../constants'
import { useToday } from '../../hooks/useToday'
import { localDateKey } from '../../utils'
import { upcomingStripDays } from '../../utils/calendarWeeks'
import { stripDayCount } from '../../utils/feedWindow'
import { Hatch } from '../ui/Hatch'
import type { MarkedDates, MonthGridContentProps } from '../../types'
import { formatDate } from '../../utils/dateFormat'

const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

// ─── Month Grid Content ───────────────────────────────────────────────────────
// Custom month calendar built from plain Views — no third-party library,
// no remounting, no loading flash.

export const MonthGridContent = memo(function MonthGridContent({ month, selectedDate, markedDates, onSelectDate, onPrevMonth, onNextMonth, inViewDate, lastDay }: MonthGridContentProps) {
  const today = useToday()
  const [year, mon] = month.split('-').map(Number)
  const monthLabel  = formatDate(new Date(year, mon - 1, 15), { month: 'long', year: 'numeric' }) // wall clock: calendar cells built from y, m, d
  const startOffset = new Date(year, mon - 1, 1).getDay() // wall clock: calendar cells built from y, m, d
  const daysInMonth = new Date(year, mon, 0).getDate()

  const cells: (number | null)[] = [
    ...Array(startOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  while (cells.length < 42) cells.push(null)
  const rows: (number | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7))

  return (
    <View style={{ backgroundColor: theme.colors.background, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.sm }}>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: theme.spacing.sm }}>
        <TouchableOpacity onPress={onPrevMonth} style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-back" size={18} color={theme.colors.text} />
        </TouchableOpacity>
        <Text style={{ flex: 1, textAlign: 'center', fontFamily: theme.fonts.display, fontSize: theme.font.size.lg, color: theme.colors.text }}>
          {monthLabel}
        </Text>
        <TouchableOpacity onPress={onNextMonth} style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-forward" size={18} color={theme.colors.text} />
        </TouchableOpacity>
      </View>
      {/* Day-of-week labels */}
      <View style={{ flexDirection: 'row', marginBottom: 4 }}>
        {DAY_LABELS.map(d => (
          <Text key={d} style={{ flex: 1, textAlign: 'center', fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.xs, fontWeight: theme.font.weight.bold, letterSpacing: 0.8, color: theme.colors.subtext }}>
            {d}
          </Text>
        ))}
      </View>
      {/* Day grid */}
      {rows.map((row, ri) => (
        <View key={ri} style={{ flexDirection: 'row' }}>
          {row.map((day, di) => {
            if (day === null) return <View key={di} style={{ flex: 1, height: 44 }} />
            const dateStr    = `${month}-${String(day).padStart(2, '0')}`
            const isSelected = dateStr === selectedDate || !!markedDates[dateStr]?.rangeEnd
            const inRange    = !!markedDates[dateStr]?.inRange
            const isToday    = dateStr === today
            const beyond     = !!lastDay && dateStr > lastDay
            const hasEvent   = !beyond && !!markedDates[dateStr]?.marked
            const inView     = !isSelected && inViewDate === dateStr
            return (
              <TouchableOpacity
                key={di}
                onPress={() => onSelectDate(dateStr)}
                disabled={beyond}
                accessibilityState={{ disabled: beyond, selected: isSelected }}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 3, opacity: beyond ? 0.6 : 1 }}
                testID={`calendar-day-${dateStr}`}
              >
                {beyond && <Hatch radius={10} />}
                <View style={{
                  width: 34, height: 34, borderRadius: 10,
                  backgroundColor: isSelected ? theme.colors.primary : inRange ? theme.colors.primary + '40' : isToday ? theme.colors.primarySoft : 'transparent',
                  borderWidth: inView ? 2 : 0, borderColor: theme.colors.primary,
                  alignItems: 'center', justifyContent: 'center',
                }}>
                  <Text maxFontSizeMultiplier={TITLE_TEXT_SCALE} style={{
                    fontFamily: theme.fonts.display,
                    fontSize: theme.font.size.md,
                    color: isSelected ? theme.colors.white : isToday ? theme.colors.primaryText : theme.colors.text,
                  }}>
                    {day}
                  </Text>
                </View>
                <View style={{ height: 5, marginTop: 1, alignItems: 'center', justifyContent: 'center' }}>
                  {hasEvent && (
                    <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: isSelected ? theme.colors.white : theme.colors.primary, opacity: isSelected ? 0.8 : 1 }} />
                  )}
                </View>
              </TouchableOpacity>
            )
          })}
        </View>
      ))}
    </View>
  )
})

const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SHORT_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

type UpcomingDaysStripProps = {
  today: string
  /** The feed window's last day: the two days after it are struck through and can't be picked. */
  lastDay: string
  selectedDate: string
  markedDates: MarkedDates
  onSelectDate: (date: string) => void
}

/**
 * Compact 50-pt days from today forward in a horizontal scroll (two weeks, #423).
 * No month header or ‹ › arrows; the 1st of a month shows "Dec 1".
 */
export const UpcomingDaysStrip = memo(function UpcomingDaysStrip({
  today,
  lastDay,
  selectedDate,
  markedDates,
  onSelectDate,
}: UpcomingDaysStripProps) {
  const days = useMemo(() => upcomingStripDays(today, stripDayCount()), [today])
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={weekNavStyles.stripScroll}
      contentContainerStyle={weekNavStyles.stripContent}
      testID="upcoming-days-strip"
    >
      {days.map(day => {
        const dateStr = localDateKey(day)
        // Today unpicked is the "Any day" state: ringed, not filled, so the strip and the
        // day pill never disagree (Dec 11 2026: "Any day" showed beside a filled Fri 11).
        const isToday = dateStr === today
        const isSelected = dateStr === selectedDate && !isToday
        const isFirst = day.getDate() === 1
        const beyond = dateStr > lastDay
        const hasGames = !beyond && !!markedDates[dateStr]?.marked
        const topLabel = isFirst ? SHORT_MONTH_NAMES[day.getMonth()] : SHORT_DAY_NAMES[day.getDay()] // wall clock: calendar cells built from y, m, d
        return (
          <TouchableOpacity
            key={dateStr}
            onPress={() => onSelectDate(dateStr)}
            disabled={beyond}
            accessibilityRole="button"
            accessibilityLabel={formatDate(day, { weekday: 'long', month: 'long', day: 'numeric' })} // wall clock: calendar cells built from y, m, d
            accessibilityState={{ selected: isSelected, disabled: beyond }}
            testID={`strip-day-${dateStr}`}
            style={[weekNavStyles.stripDay, isToday && weekNavStyles.stripDayToday, isSelected && weekNavStyles.stripDaySelected, beyond && weekNavStyles.stripDayBeyond]}
          >
            {beyond && <Hatch radius={25} />}
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={COMPACT_TEXT_SCALE}
              style={[
                weekNavStyles.stripDayName,
                isSelected && { color: theme.colors.white },
              ]}
            >
              {topLabel}
            </Text>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={COMPACT_TEXT_SCALE}
              style={[
                weekNavStyles.stripDayNum,
                isSelected
                  ? { color: theme.colors.white }
                  : isToday
                    ? { color: theme.colors.primaryText }
                    : null,
              ]}
            >
              {day.getDate()}
            </Text>
            <View style={weekNavStyles.stripDotRow}>
              {hasGames && (
                <View
                  style={[
                    weekNavStyles.stripDot,
                    { backgroundColor: isSelected ? theme.colors.accent : theme.colors.primary },
                  ]}
                />
              )}
            </View>
          </TouchableOpacity>
        )
      })}
    </ScrollView>
  )
})

export const weekNavStyles = StyleSheet.create({
  stripScroll: {
    flexGrow: 0,
  },
  stripContent: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.xs,
    paddingBottom: theme.spacing.sm,
    gap: 8,
  },
  stripDay: {
    width: 50,
    minHeight: 56,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  stripDaySelected: {
    backgroundColor: theme.colors.primary,
  },
  /** Today, when no day is picked: a ring, not the filled "picked" look. */
  stripDayToday: {
    borderWidth: 2,
    borderColor: theme.colors.primary,
  },
  /** Past the feed window: struck through (Hatch), no card, faded. */
  stripDayBeyond: {
    backgroundColor: 'transparent',
    opacity: 0.6,
  },
  stripDayName: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.xs,
    color: theme.colors.subtext,
  },
  stripDayNum: {
    fontFamily: theme.fonts.display,
    fontSize: theme.font.heading.sm,
    lineHeight: 20,
    color: theme.colors.text,
  },
  stripDotRow: {
    height: 4,
    flexDirection: 'row',
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stripDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
})
