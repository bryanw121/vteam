import React, { useMemo } from 'react'
import { ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native'
import { Text } from '../ui/Text'
import { BottomSheet } from '../ui/BottomSheet'
import { Hatch } from '../ui/Hatch'
import { BREAKPOINTS, TIGHT_TEXT_SCALE, theme } from '../../constants'
import { FEED_DAY_COPY } from '../../constants/copy'
import { daySheetMonths } from '../../utils/feedWindow'
import { formatDate } from '../../utils/dateFormat'
import type { FeedDaySheetProps } from '../../types'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function spoken(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return formatDate(new Date(y, m - 1, d), { weekday: 'long', month: 'long', day: 'numeric' }) // wall clock: built from a date key
}

/**
 * The day picker (Dec 4 2026; a standard calendar since Dec 6, #573): one block per month with
 * its name above it, Sunday first, blanks before the 1st. A lavender band covers the days the
 * feed shows; later days are struck through and can't be picked, so how far ahead we look reads
 * without words. A dot marks a day with games. On phones the months scroll inside the sheet
 * (the desktop dialog scrolls its own body).
 */
export default function FeedDaySheet({ visible, today, selectedDate, markedDates, onSelect, onDismiss }: FeedDaySheetProps) {
  const months = useMemo(() => daySheetMonths(today), [today])
  const { width, height } = useWindowDimensions()
  const Scroll = width >= BREAKPOINTS.sidebar ? View : ScrollView
  const scrollProps = width >= BREAKPOINTS.sidebar ? {} : { style: { maxHeight: Math.round(height * 0.6) }, testID: 'day-sheet-months' }
  const anyDay = selectedDate === today
  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title={FEED_DAY_COPY.sheetTitle}>
      <View style={styles.body} testID="day-sheet">
        <TouchableOpacity
          onPress={() => onSelect(today)}
          style={[styles.anyDay, anyDay && styles.anyDayOn]}
          accessibilityRole="button"
          accessibilityState={{ selected: anyDay }}
          aria-pressed={anyDay}
          testID="day-sheet-any"
        >
          <Text style={[styles.anyDayText, anyDay && styles.anyDayTextOn]}>{FEED_DAY_COPY.any}</Text>
        </TouchableOpacity>
        <View style={styles.row}>
          {WEEKDAYS.map((d, i) => (
            <Text key={i} style={styles.weekday} maxFontSizeMultiplier={TIGHT_TEXT_SCALE}>{d}</Text>
          ))}
        </View>
        <Scroll {...scrollProps}>
          {months.map(month => (
            <View key={month.key} style={styles.monthBlock} testID={`day-sheet-month-${month.key}`}>
              <Text style={styles.monthTitle} accessibilityRole="header">{month.title}</Text>
              {month.weeks.map((week, wi) => (
              <View key={`${month.key}-${wi}`} style={styles.row}>
                {week.map((cell, ci) => {
                  if (!cell) return <View key={`blank-${ci}`} style={styles.cellWrap} />
                  const selected = cell.date === selectedDate
                  const isToday = cell.date === today
                  const games = cell.inWindow && !!markedDates[cell.date]?.marked
                  const beyond = !cell.past && !cell.inWindow
                  return (
                    <View
                      key={cell.date}
                      style={[
                        styles.cellWrap,
                        cell.inWindow && styles.band,
                        cell.bandStart && styles.bandStart,
                        cell.bandEnd && styles.bandEnd,
                      ]}
                    >
                      {beyond && <Hatch />}
                      <TouchableOpacity
                        disabled={!cell.inWindow}
                        onPress={() => onSelect(cell.date)}
                        accessibilityRole="button"
                        accessibilityLabel={`${spoken(cell.date)}, ${games ? FEED_DAY_COPY.games : cell.inWindow ? FEED_DAY_COPY.noGames : FEED_DAY_COPY.notShown}`}
                        accessibilityState={{ selected, disabled: !cell.inWindow }}
                        aria-pressed={selected}
                        testID={`day-sheet-${cell.date}`}
                        style={[styles.cell, selected && styles.cellSelected, isToday && !selected && styles.cellToday]}
                      >
                        <Text
                          maxFontSizeMultiplier={TIGHT_TEXT_SCALE}
                          style={[styles.day, !cell.inWindow && styles.dayOut, selected && styles.daySelected]}
                        >
                          {cell.day}
                        </Text>
                        <View style={[styles.dot, games && (selected ? styles.dotOnSelected : styles.dotOn)]} />
                      </TouchableOpacity>
                    </View>
                  )
                })}
              </View>
            ))}
            </View>
          ))}
        </Scroll>
        <View style={styles.key} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.keyItem}>
            <View style={styles.keyBand} />
            <Text style={styles.keyText}>{FEED_DAY_COPY.windowKey}</Text>
          </View>
          <View style={styles.keyItem}>
            <View style={[styles.dot, styles.dotOn]} />
            <Text style={styles.keyText}>{FEED_DAY_COPY.gamesKey}</Text>
          </View>
        </View>
      </View>
    </BottomSheet>
  )
}

const CELL = 48
const styles = StyleSheet.create({
  body: { gap: 6 },
  anyDay: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.background,
    marginTop: -theme.spacing.sm,
  },
  anyDayOn: { backgroundColor: theme.colors.primary },
  anyDayText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.sm, color: theme.colors.text },
  anyDayTextOn: { color: theme.colors.white },
  row: { flexDirection: 'row' },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.xs,
    color: theme.colors.subtext,
  },
  cellWrap: { flex: 1, height: CELL + 4, alignItems: 'center', justifyContent: 'center' },
  band: { backgroundColor: theme.colors.primarySoft },
  bandStart: { borderTopLeftRadius: (CELL + 4) / 2, borderBottomLeftRadius: (CELL + 4) / 2 },
  bandEnd: { borderTopRightRadius: (CELL + 4) / 2, borderBottomRightRadius: (CELL + 4) / 2 },
  cell: { width: 44, height: CELL, borderRadius: theme.radius.md, alignItems: 'center', justifyContent: 'center' },
  cellSelected: { backgroundColor: theme.colors.primary },
  cellToday: { borderWidth: 2, borderColor: theme.colors.primary },
  monthBlock: { gap: 6, marginBottom: theme.spacing.md },
  monthTitle: { fontFamily: theme.fonts.display, fontSize: theme.font.size.md, color: theme.colors.text, marginTop: theme.spacing.xs },
  day: { fontFamily: theme.fonts.display, fontSize: theme.font.size.md, color: theme.colors.text },
  dayOut: { color: theme.colors.subtext, opacity: 0.55 },
  daySelected: { color: theme.colors.white },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
  dotOn: { backgroundColor: theme.colors.primary },
  dotOnSelected: { backgroundColor: theme.colors.white },
  key: { flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.xs },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyBand: { width: 22, height: 12, borderRadius: 6, backgroundColor: theme.colors.primarySoft },
  keyText: { fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtext },
})
