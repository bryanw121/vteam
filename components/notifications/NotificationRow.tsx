import React from 'react'
import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { shared } from '../../constants/styles'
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
      style={[shared.inboxRow, unread && shared.inboxRowUnread]}
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${item.title}`}
      testID={unread ? 'notification-row-unread' : 'notification-row'}
    >
      <View style={[shared.inboxIconTile, { backgroundColor: hue + '1F' }]}>
        <Ionicons name={kind.icon} size={20} color={hue} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[shared.inboxTitle, unread && shared.inboxTitleUnread]} numberOfLines={2}>{item.title}</Text>
        <Text style={shared.inboxBody} numberOfLines={3}>{inboxBody(item)}</Text>
        <NotificationCheerChips data={item.data} />
        <Text style={[shared.captionStrong, { marginTop: 6 }]}>{formatShortTime(item.created_at)}</Text>
      </View>
      {unread ? <View style={shared.inboxDot} accessibilityElementsHidden importantForAccessibility="no" /> : null}
    </TouchableOpacity>
  )
}
