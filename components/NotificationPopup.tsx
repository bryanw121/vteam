import React, { useMemo } from 'react'
import { SectionList, Modal, Pressable, TouchableOpacity, View } from 'react-native'
import { Text } from './ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { theme } from '../constants'
import { useNeedsConnection } from '../hooks/useNeedsConnection'
import type { NotificationItem } from '../types'
import { NotificationRow } from './notifications/NotificationRow'
import { NotificationSectionHeader } from './notifications/NotificationSectionHeader'
import { inboxSections } from '../utils/notificationUtils'
import { Spinner } from './ui/Spinner'

type Props = {
  visible: boolean
  items: NotificationItem[]
  loading: boolean
  unreadCount: number
  insetTop: number
  windowWidth: number
  onDismiss: () => void
  onOpenItem: (item: NotificationItem) => void
  onMarkAllRead: () => void
  onSeeAll: () => void
}

export function NotificationPopup({
  visible,
  items,
  loading,
  unreadCount,
  insetTop,
  windowWidth,
  onDismiss,
  onOpenItem,
  onMarkAllRead,
  onSeeAll,
}: Props) {
  const offline = useNeedsConnection()
  // Today and Earlier (#692), the same rows as the inbox.
  const sections = useMemo(() => inboxSections(items.slice(0, 15), Date.now(), true), [items])
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onDismiss}
      statusBarTranslucent
    >
      <Pressable
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        onPress={onDismiss}
      />
      <View
        style={{
          position: 'absolute',
          top: insetTop + 48,
          right: theme.spacing.lg,
          width: Math.min(380, windowWidth - theme.spacing.lg * 2),
          maxHeight: 520,
          backgroundColor: theme.colors.card,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          shadowColor: theme.colors.black,
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.10,
          shadowRadius: 8,
          elevation: 6,
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <View style={{
          flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
          paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm,
          borderBottomWidth: 1, borderBottomColor: theme.colors.border,
        }}>
          <Text style={{ fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text }}>
            Notifications
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
            {unreadCount > 0 && (
              <TouchableOpacity onPress={onMarkAllRead} disabled={offline} style={offline && { opacity: 0.5 }} hitSlop={8}>
                <Text style={{ fontSize: theme.font.size.sm, color: theme.colors.subtext, fontWeight: theme.font.weight.medium }}>
                  Read all
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={onSeeAll} hitSlop={8}>
              <Text style={{ fontSize: theme.font.size.sm, color: theme.colors.primaryText, fontWeight: theme.font.weight.semibold }}>
                See all
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Scrollable list */}
        <SectionList
          sections={sections}
          keyExtractor={item => item.id}
          style={{ maxHeight: 420 }}
          contentContainerStyle={{ padding: theme.spacing.sm }}
          stickySectionHeadersEnabled={false}
          initialNumToRender={20}
          scrollEnabled
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          testID="notification-list"
          ListEmptyComponent={
            loading ? (
              <View style={{ padding: theme.spacing.lg, alignItems: 'center' }}>
                <Spinner color={theme.colors.primaryText} />
              </View>
            ) : (
              <View style={{ paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.lg, alignItems: 'center', gap: theme.spacing.sm }}>
                <Ionicons name="notifications-off-outline" size={28} color={theme.colors.subtext} />
                <Text style={{ fontSize: theme.font.size.sm, color: theme.colors.subtext, textAlign: 'center' }}>
                  You're all caught up
                </Text>
              </View>
            )
          }
          renderSectionHeader={({ section }) => <NotificationSectionHeader section={section} first={section === sections[0]} />}
          renderItem={({ item }) => <NotificationRow item={item} onPress={onOpenItem} compact />}
        />
      </View>
    </Modal>
  )
}
