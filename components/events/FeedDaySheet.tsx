import React, { useMemo, useState } from 'react'
import { ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native'
import { Text } from '../ui/Text'
import { BottomSheet } from '../ui/BottomSheet'
import { Button } from '../Button'
import { Hatch } from '../ui/Hatch'
import { BREAKPOINTS, TIGHT_TEXT_SCALE, theme } from '../../constants'
import { FEED_DAY_COPY } from '../../constants/copy'
import { daySheetMonths } from '../../utils/feedWindow'
import { daysInRange, nextRangePick } from '../../utils/urlState'
import { dayPillLabel } from './FeedDay'
import { formatDate } from '../../utils/dateFormat'
import type { FeedDaySheetProps } from '../../types'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function spoken(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return formatDate(new Date(y, m - 1, d), { weekday: 'long', month: 'long', day: 'numeric' }) // wall clock: built from a date key
}

/**
 * The day picker (Dec 4 2026; a standard calendar since Dec 6, #573; days picked like Google
 * Flights since Dec 7): tap a start day, tap an end day, the days between fill in, then Show.
 * Show with only a start picks that one day. Nothing applies until Show; Any day goes back. one block per month with
 * its name above it, Sunday first, blanks before the 1st. A lavender band covers the days the
 * feed shows; later days are struck through and can't be picked, so how far ahead we look reads
 * without words. A dot marks a day with games. On phones the months scroll inside the sheet
 * (the desktop dialog scrolls its own body).
 */
export default function FeedDaySheet({ visible, today, selectedDate, rangeEnd, markedDates, onSelect, onSelectRange, onDismiss }: FeedDaySheetProps) {
  const months = useMemo(() => daySheetMonths(today), [today])
  const { width, height } = useWindowDimensions()
  const Scroll = width >= BREAKPOINTS.sidebar ? View : ScrollView
  const scrollProps = width >= BREAKPOINTS.sidebar ? {} : { nestedScrollEnabled: true, style: { maxHeight: Math.round(height * 0.6) }, testID: 'day-sheet-months' }
  const anyDay = selectedDate === today && !rangeEnd
  const [pick, setPick] = useState<{ from: string | null; to: string | null }>(() => (anyDay ? { from: null, to: null } : { from: selectedDate, to: rangeEnd }))
  const shownCount = useMemo(() => {
    const games = (d: string) => markedDates[d]?.games ?? (markedDates[d]?.marked ? 1 : 0)
    if (!pick.from) return months.flatMap(m => m.weeks.flat()).reduce((n, c) => n + (c?.inWindow ? games(c.date) : 0), 0)
    return daysInRange(pick.from, pick.to ?? pick.from).reduce((n, d) => n + games(d), 0)
  }, [pick, markedDates, months])
  const hint = !pick.from ? FEED_DAY_COPY.hintStart : pick.to ? `${dayPillLabel(pick.from)} – ${dayPillLabel(pick.to)}` : FEED_DAY_COPY.hintEnd(dayPillLabel(pick.from))
  const show = () => {
    if (!pick.from) onSelect(today)
    else if (pick.to) onSelectRange(pick.from, pick.to)
    else onSelect(pick.from)
  }
  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title={FEED_DAY_COPY.sheetTitle}>
      <View style={styles.body} testID="day-sheet">
        <Text style={styles.hint} testID="day-sheet-hint" accessibilityLiveRegion="polite">{hint}</Text>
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
                  const isStart = cell.date === pick.from
                  const isEnd = !!pick.to && cell.date === pick.to
                  const selected = isStart || isEnd
                  const between = !!pick.from && !!pick.to && cell.date > pick.from && cell.date < pick.to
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
                        between && styles.pickBand,
                        isStart && !!pick.to && styles.pickBandStart,
                        isEnd && styles.pickBandEnd,
                      ]}
                    >
                      {beyond && <Hatch />}
                      <TouchableOpacity
                        disabled={!cell.inWindow}
                        onPress={() => setPick(p => nextRangePick(p, cell.date))}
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
        <View style={styles.actions}>
          <View style={{ flex: 1 }}>
            <Button label={FEED_DAY_COPY.any} variant="secondary" onPress={() => onSelect(today)} testID="day-sheet-any" />
          </View>
          <View style={{ flex: 2 }}>
            <Button label={FEED_DAY_COPY.show(shownCount)} onPress={show} testID="day-sheet-show" />
          </View>
        </View>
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
  hint: { fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtext, marginTop: -theme.spacing.sm, minHeight: 20 },
  actions: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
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
  // The picked range (Dec 7 2026): a stronger band than the window's, joining the two ends.
  pickBand: { backgroundColor: theme.colors.primary + '40' },
  pickBandStart: { backgroundColor: theme.colors.primary + '40', borderTopLeftRadius: (CELL + 4) / 2, borderBottomLeftRadius: (CELL + 4) / 2 },
  pickBandEnd: { backgroundColor: theme.colors.primary + '40', borderTopRightRadius: (CELL + 4) / 2, borderBottomRightRadius: (CELL + 4) / 2 },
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
