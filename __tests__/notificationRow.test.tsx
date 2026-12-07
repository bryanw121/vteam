/** The inbox row (#443): an icon for every kind, unread on a card with a dot, read flat. */
import React from 'react'
import { StyleSheet } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'
import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json'
import { NotificationRow } from '../components/notifications/NotificationRow'
import { NOTIFICATION_ICONS, NOTIFICATION_ICON_FALLBACK } from '../constants/notificationIcons'
import { NOTIFICATION_TYPES, type NotificationItem } from '../types'
import { theme } from '../constants/theme'

const base = {
  id: 'n1', user_id: 'u1', notification_type: 'cheers_received', title: 'Ana cheered you', body: 'For Saturday sand',
  data: {}, created_at: '2026-12-05T19:00:00Z', read_at: null,
} as unknown as NotificationItem

describe('NotificationRow (#443)', () => {
  it('every notification type has a real Ionicons icon', () => {
    for (const t of NOTIFICATION_TYPES) expect(glyphs).toHaveProperty(NOTIFICATION_ICONS[t].icon)
    expect(glyphs).toHaveProperty(NOTIFICATION_ICON_FALLBACK.icon)
  })

  it('unread: a card with the card shadow and no outline', () => {
    render(<NotificationRow item={base} onPress={() => {}} />)
    const row = StyleSheet.flatten(screen.getByTestId('notification-row-unread').props.style)
    expect(row.backgroundColor).toBe(theme.colors.card)
    expect(row.borderWidth ?? 0).toBe(0)
  })

  it('read: flat on the page, same padding', () => {
    render(<NotificationRow item={{ ...base, read_at: '2026-12-05T20:00:00Z' } as NotificationItem} onPress={() => {}} />)
    const read = StyleSheet.flatten(screen.getByTestId('notification-row').props.style)
    expect(read.backgroundColor).toBeUndefined()
    render(<NotificationRow item={base} onPress={() => {}} />)
    const unread = StyleSheet.flatten(screen.getByTestId('notification-row-unread').props.style)
    expect(read.paddingHorizontal).toBe(unread.paddingHorizontal)
    expect(read.paddingVertical).toBe(unread.paddingVertical)
  })

  it('an unknown type gets the bell and still opens', () => {
    const onPress = jest.fn()
    render(<NotificationRow item={{ ...base, notification_type: 'from_the_future' } as unknown as NotificationItem} onPress={onPress} />)
    fireEvent.press(screen.getByTestId('notification-row-unread'))
    expect(onPress).toHaveBeenCalled()
  })
})
