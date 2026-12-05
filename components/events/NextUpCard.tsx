import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { Text } from '../ui/Text'
import { theme } from '../../constants'
import { parseEventDate } from '../../utils'
import type { NextUpCardProps } from '../../types'
import { cityDate, cityDateKey, cityParts, cityToday, nextDateKey } from '../../utils/cityTime'

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

/**
 * The pill on the desktop "Next up" card: TONIGHT (today from 5pm) / TODAY /
 * TOMORROW, the weekday within the coming week, else a short date ("NOV 14").
 */
export function nextUpLabel(eventDate: string, now: Date = new Date()): string {
  // In the game's city, not the phone's (#527).
  const d = parseEventDate(eventDate)
  const dayKey = cityDateKey(d)
  const today = cityToday(now)
  const p = cityParts(d)
  if (dayKey === today) return p.hour >= 17 ? 'TONIGHT' : 'TODAY'
  if (dayKey === nextDateKey(today)) return 'TOMORROW'
  if (dayKey < nextDateKey(today, 7)) return WEEKDAYS[p.weekday]
  return cityDate(d, { month: 'short', day: 'numeric' }).toUpperCase()
}

/** Desktop right-rail card for the next club event in the feed. */
export function NextUpCard({ event, onPress }: NextUpCardProps) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={styles.card} accessibilityRole="button" testID="next-up-card">
      <View style={styles.pillRow}>
        <View style={styles.pill}>
          <Text style={styles.pillText}>{nextUpLabel(event.event_date)}</Text>
        </View>
      </View>
      <Text style={styles.title} numberOfLines={1}>{event.title}</Text>
      {!!event.location && <Text style={styles.location} numberOfLines={1}>{event.location}</Text>}
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.primary, borderRadius: theme.radius.lg, padding: 14, marginBottom: 6 },
  pillRow: { flexDirection: 'row', gap: 6, marginBottom: theme.spacing.sm },
  pill: { paddingHorizontal: theme.spacing.sm, paddingVertical: 3, borderRadius: theme.radius.full, backgroundColor: theme.colors.accent },
  pillText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.xs, color: theme.colors.accentInk },
  title: { fontFamily: theme.fonts.display, fontWeight: '700', fontSize: theme.font.size.lgm, letterSpacing: -0.3, color: theme.colors.onPrimary, marginBottom: theme.spacing.xs },
  // White at 90%: 4.5:1 or better on the purple card.
  location: { fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.onPrimary, opacity: 0.9 },
})
