import React, { useState } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { BottomSheet, Chip } from '../ui'
import { theme } from '../../constants'
import { FEED_WHEN_COPY } from '../../constants/copy'
import { GAME_ALERT_TIME_BUCKETS } from '../../constants/gameAlerts'
import { hitV } from '../../utils/hitArea'
import type { FeedWhen } from '../../types'

const PILL_HIT = hitV(36)

type WhenChipsProps = {
  active: FeedWhen
  onSelect: (when: FeedWhen) => void
}

/**
 * Third filter group inside `FeedFilterSheet` (#419 + #423): Any time,
 * Weekday evenings, Weekday daytime, Weekends.
 */
export function FeedWhenChips({ active, onSelect }: WhenChipsProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.heading}>{FEED_WHEN_COPY.heading}</Text>
      <View style={styles.chipsWrap}>
        <Chip
          testID="when-any"
          label={FEED_WHEN_COPY.any}
          variant="tint"
          active={active === 'any'}
          onPress={() => onSelect('any')}
        />
        {GAME_ALERT_TIME_BUCKETS.map(bucket => (
          <Chip
            key={bucket.key}
            testID={`when-${bucket.key}`}
            label={bucket.label}
            variant="tint"
            active={active === bucket.key}
            onPress={() => onSelect(active === bucket.key ? 'any' : bucket.key)}
          />
        ))}
      </View>
    </View>
  )
}

type WhenPillProps = {
  value: FeedWhen
  onChange: (when: FeedWhen) => void
}

/**
 * Standalone "When" pill + sheet matching `FeedCityPill` (#419): "Any time",
 * "Evenings", "Daytime", "Weekends".
 */
export function FeedWhenPill({ value, onChange }: WhenPillProps) {
  const [open, setOpen] = useState(false)
  const active = value !== 'any'
  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        style={PILL_HIT}
        hitSlop={{ top: 6, bottom: 6 }}
        accessibilityRole="button"
        accessibilityLabel={`${FEED_WHEN_COPY.heading}: ${FEED_WHEN_COPY[value]}`}
        testID="feed-when"
      >
        <View style={[styles.pill, active && styles.pillActive]}>
          <Ionicons
            name="time-outline"
            size={15}
            color={active ? theme.colors.white : theme.colors.primaryText}
          />
          <Text style={[styles.pillText, active && styles.pillTextActive]} numberOfLines={1}>
            {FEED_WHEN_COPY[value]}
          </Text>
          <Ionicons
            name="chevron-down"
            size={14}
            color={active ? theme.colors.white : theme.colors.subtext}
          />
        </View>
      </TouchableOpacity>
      <FeedWhenSheet
        visible={open}
        value={value}
        onSelect={next => { onChange(next); setOpen(false) }}
        onDismiss={() => setOpen(false)}
      />
    </>
  )
}

type WhenSheetProps = {
  visible: boolean
  value: FeedWhen
  onSelect: (when: FeedWhen) => void
  onDismiss: () => void
}

export function FeedWhenSheet({ visible, value, onSelect, onDismiss }: WhenSheetProps) {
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
  section: { marginBottom: theme.spacing.md },
  heading: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.sm,
    color: theme.colors.subtext,
    marginBottom: theme.spacing.xs,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.card,
  },
  pillActive: { backgroundColor: theme.colors.primary },
  pillText: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.sm,
    color: theme.colors.text,
    maxWidth: 140,
  },
  pillTextActive: { color: theme.colors.white },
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
