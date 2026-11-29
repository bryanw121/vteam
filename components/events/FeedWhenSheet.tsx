import React from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { BottomSheet } from '../ui/BottomSheet'
import { theme } from '../../constants'
import { FEED_WHEN_COPY } from '../../constants/copy'
import { GAME_ALERT_TIME_BUCKETS } from '../../constants/gameAlerts'
import type { FeedWhen } from '../../types'

type WhenSheetProps = {
  visible: boolean
  value: FeedWhen
  onSelect: (when: FeedWhen) => void
  onDismiss: () => void
}

export default function FeedWhenSheet({ visible, value, onSelect, onDismiss }: WhenSheetProps) {
  const options: Array<{ id: FeedWhen; label: string; note?: string }> = [
    { id: 'any', label: FEED_WHEN_COPY.any },
    ...GAME_ALERT_TIME_BUCKETS.map(b => ({
      id: b.key,
      label: b.label,
      note: FEED_WHEN_COPY.notes[b.key],
    })),
  ]

  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title={FEED_WHEN_COPY.sheetTitle}>
      <View style={styles.options} role="radiogroup" aria-label={FEED_WHEN_COPY.sheetTitle}>
        {options.map(opt => {
          const on = opt.id === value
          return (
            <TouchableOpacity
              key={opt.id}
              onPress={() => onSelect(opt.id)}
              style={[styles.option, on && styles.optionOn]}
              role="radio"
              aria-checked={on}
              accessibilityState={{ selected: on }}
              testID={`feed-when-${opt.id}`}
            >
              <View style={styles.optionCopy}>
                <Text style={styles.optionText}>{opt.label}</Text>
                {opt.note ? <Text style={styles.optionNote}>{opt.note}</Text> : null}
              </View>
              {on ? <Ionicons name="checkmark" size={20} color={theme.colors.primaryText} /> : null}
            </TouchableOpacity>
          )
        })}
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  options: { gap: theme.spacing.sm },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  optionOn: { borderColor: theme.colors.primary, backgroundColor: theme.colors.background },
  optionCopy: { flex: 1 },
  optionText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.text },
  optionNote: { fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtext },
})
