import React from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { shared } from '../../constants/styles'
import { theme } from '../../constants/theme'
import { NOTIFICATION_ICONS, NOTIFICATION_ICON_FALLBACK } from '../../constants/notificationIcons'
import { TONE_COLOR } from '../../constants/tones'
import { NotificationCheerChips } from '../NotificationCheerChips'
import { inboxBody } from '../../utils/notificationGroups'
import { formatShortTime } from '../../utils/notificationUtils'
import type { NotificationRowProps, NotificationType } from '../../types'

/**
 * One notification (#443, Party invite layout, like Chat's rows): an icon tile for its kind,
 * then title, body, cheer chips and time. Unread rows sit on a card with a pink dot; read rows
 * are flat on the page with the same padding.
 */
export function NotificationRow({ item, onPress }: NotificationRowProps) {
  const unread = !item.read_at
  const kind = NOTIFICATION_ICONS[item.notification_type as NotificationType] ?? NOTIFICATION_ICON_FALLBACK
  const hue = TONE_COLOR[kind.tone]
  return (
    <TouchableOpacity
      onPress={() => onPress(item)}
      style={[styles.inboxRow, unread && styles.inboxRowUnread]}
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${item.title}`}
      testID={unread ? 'notification-row-unread' : 'notification-row'}
    >
      <View style={[styles.inboxIconTile, { backgroundColor: hue + '1F' }]}>
        <Ionicons name={kind.icon} size={20} color={hue} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.inboxTitle, unread && styles.inboxTitleUnread]} numberOfLines={2}>{item.title}</Text>
        <Text style={styles.inboxBody} numberOfLines={3}>{inboxBody(item)}</Text>
        <NotificationCheerChips data={item.data} />
        <Text style={[shared.captionStrong, { marginTop: 6 }]}>{formatShortTime(item.created_at)}</Text>
      </View>
      {unread ? <View style={styles.inboxDot} accessibilityElementsHidden importantForAccessibility="no" /> : null}
    </TouchableOpacity>
  )
}

// Kept here, not in constants/styles.ts: only the inbox draws them, and the shared sheet is in the
// first-load scripts (first-visit budget).
const { colors, fonts, font, radius, shadow } = theme
const styles = StyleSheet.create({
  // Inbox rows (#443, Party invite): unread on a card with the card shadow and a pink dot, read
  // flat on the page with the same padding, so nothing moves when a row is read (like Chat).
  inboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 6,
    borderRadius: radius.lg,
  },
  inboxRowUnread: { backgroundColor: colors.card, ...shadow.card },
  inboxIconTile: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  inboxTitle: { fontFamily: fonts.bodyMedium, fontSize: font.size.md, color: colors.text },
  inboxTitleUnread: { fontFamily: fonts.bodySemiBold },
  inboxBody: { fontFamily: fonts.body, fontSize: font.size.sm, color: colors.subtextStrong, marginTop: 2, lineHeight: 20 },
  inboxDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.hot, marginTop: 6, flexShrink: 0 }
})
