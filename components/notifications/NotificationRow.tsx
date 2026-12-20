import React from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, useWrappingRow } from '../ui/Text'
import { theme } from '../../constants/theme'
import { NOTIFICATION_ICONS, NOTIFICATION_ICON_FALLBACK } from '../../constants/notificationIcons'
import { TONE_COLOR } from '../../constants/tones'
import { NotificationCheerChips } from '../NotificationCheerChips'
import { inboxBody } from '../../utils/notificationGroups'
import { inboxActivityAt, inboxTimeLabel } from '../../utils/notificationUtils'
import type { NotificationRowProps, NotificationType } from '../../types'

/**
 * One notification (#443, restyled by day in #692): an icon tile for its kind, title and body,
 * then a right column with a short time ("3h", "Fri") and the pink dot. Unread rows sit on a card;
 * read rows are flat on the page with the same padding, so nothing moves when a row is read.
 * `compact` (the bell dropdown) puts unread rows on a lavender tint instead of a card.
 */
export function NotificationRow({ item, onPress, now, compact }: NotificationRowProps) {
  const unread = !item.read_at
  const kind = NOTIFICATION_ICONS[item.notification_type as NotificationType] ?? NOTIFICATION_ICON_FALLBACK
  const hue = TONE_COLOR[kind.tone]
  // With big text the time and the dot go on their own line under the words (#605).
  const wraps = useWrappingRow(100)
  const time = inboxTimeLabel(inboxActivityAt(item), now ?? Date.now())
  return (
    <TouchableOpacity
      onPress={() => onPress(item)}
      style={[styles.row, wraps.row, unread && (compact ? styles.rowUnreadCompact : styles.rowUnread)]}
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${item.title}${time ? `, ${time}` : ''}`}
      testID={unread ? 'notification-row-unread' : 'notification-row'}
    >
      <View style={[styles.iconTile, { backgroundColor: hue + '1F' }]}>
        <Ionicons name={kind.icon} size={20} color={hue} />
      </View>
      <View style={[styles.main, wraps.words]}>
        <Text style={[styles.title, unread && styles.titleUnread]}>{item.title}</Text>
        <Text style={styles.body}>{inboxBody(item)}</Text>
        <NotificationCheerChips data={item.data} />
      </View>
      <View style={[styles.side, wraps.row && styles.sideUnder]}>
        <Text style={styles.time} testID="notification-time">{time}</Text>
        {unread ? <View style={styles.dot} accessibilityElementsHidden importantForAccessibility="no" /> : null}
      </View>
    </TouchableOpacity>
  )
}

// Kept here, not in constants/styles.ts: only the inbox draws them, and the shared sheet is in the
// first-load scripts (first-visit budget).
const { colors, fonts, font, radius, shadow, spacing } = theme
const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 6,
    borderRadius: radius.lg,
  },
  rowUnread: { backgroundColor: colors.card, ...shadow.card },
  rowUnreadCompact: { backgroundColor: colors.background },
  iconTile: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  main: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.bodyMedium, fontSize: font.size.lgs, color: colors.text, lineHeight: 20 },
  titleUnread: { fontFamily: fonts.bodySemiBold },
  body: { fontFamily: fonts.body, fontSize: font.size.smd, color: colors.subtextStrong, marginTop: 2, lineHeight: 18 },
  side: { alignItems: 'flex-end', alignSelf: 'stretch', justifyContent: 'center', gap: spacing.xs + 2, flexShrink: 0 },
  sideUnder: { alignSelf: 'center', marginLeft: 'auto', flexDirection: 'row', alignItems: 'center' },
  time: { fontFamily: fonts.bodyMedium, fontSize: font.size.sm, color: colors.subtext },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.hot },
})
