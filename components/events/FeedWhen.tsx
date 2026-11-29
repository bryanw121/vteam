import React, { Suspense, lazy, useState } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { Chip } from '../ui/Chip'
import { theme } from '../../constants'
import { FEED_WHEN_COPY } from '../../constants/copy'
import { hitV } from '../../utils/hitArea'
import type { FeedWhen, GameAlertTime } from '../../types'

const FeedWhenSheet = lazy(() => import('./FeedWhenSheet'))

const PILL_HIT = hitV(36)

const WHEN_BUCKETS: readonly { key: GameAlertTime; label: string }[] = [
  { key: 'weekday_evening', label: 'Weekday evenings' },
  { key: 'weekday_day', label: 'Weekday daytime' },
  { key: 'weekend', label: 'Weekends' },
]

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
        {WHEN_BUCKETS.map(bucket => (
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
 * Standalone "When" pill + lazy-loaded sheet matching `FeedCityPill` (#419):
 * "Any time", "Evenings", "Daytime", "Weekends".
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
      {open ? (
        <Suspense fallback={null}>
          <FeedWhenSheet
            visible={open}
            value={value}
            onSelect={next => { onChange(next); setOpen(false) }}
            onDismiss={() => setOpen(false)}
          />
        </Suspense>
      ) : null}
    </>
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
})
