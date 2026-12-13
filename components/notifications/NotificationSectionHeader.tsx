import React from 'react'
import { StyleSheet } from 'react-native'
import { Text } from '../ui/Text'
import { theme } from '../../constants/theme'
import { inboxSectionLabel } from '../../utils/notificationUtils'
import type { InboxSection } from '../../types'

type Props = { section: InboxSection; first?: boolean }

/** "TODAY · 3 NEW", "YESTERDAY": the day header over a run of inbox rows (#692). */
export function NotificationSectionHeader({ section, first }: Props) {
  return (
    <Text
      style={[styles.header, first && styles.first]}
      accessibilityRole="header"
      testID="notifications-section"
    >
      {inboxSectionLabel(section)}
    </Text>
  )
}

const { colors, fonts, font, spacing } = theme
const styles = StyleSheet.create({
  header: {
    fontFamily: fonts.bodyBold,
    fontSize: font.size.sm,
    letterSpacing: 0.96,
    textTransform: 'uppercase',
    color: colors.subtext,
    marginTop: spacing.md - 2,
    marginBottom: spacing.xs,
    marginHorizontal: 12,
  },
  first: { marginTop: spacing.xs },
})
