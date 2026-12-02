import React from 'react'
import { Pressable, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { shared, theme } from '../../constants'

type Props = {
  open: boolean
  onToggle: () => void
  /** What the fields inside are set to (`moreOptionsSummary`). */
  summary: string
  children: React.ReactNode
}

/**
 * The host form's optional fields behind one row (Dec 2 2026): surface, skill level,
 * description, What to bring, approval, Repeat, club and Save as template. Closed, the
 * row says what they are set to, so most games publish without opening it.
 */
export function MoreOptionsSection({ open, onToggle, summary, children }: Props) {
  return (
    <>
      <View style={shared.hostFieldCard}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          aria-expanded={open}
          accessibilityLabel={`More options: ${summary}`}
          testID="host-more-options"
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
        >
          <View style={{ flex: 1 }}>
            <Text style={[shared.hostFieldLabel, { marginBottom: 0 }]}>More options</Text>
            <Text style={shared.caption} numberOfLines={2}>{summary}</Text>
          </View>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.colors.subtext} />
        </Pressable>
      </View>
      {open && children}
    </>
  )
}
