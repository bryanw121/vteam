import React from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from '../ui/Text'
import { Chip } from '../ui/Chip'
import { theme } from '../../constants'
import { FEED_WHEN_COPY } from '../../constants/copy'
import type { FeedWhen, GameAlertTime } from '../../types'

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

const styles = StyleSheet.create({
  section: { marginBottom: theme.spacing.md },
  heading: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.sm,
    color: theme.colors.subtext,
    marginBottom: theme.spacing.xs,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
})
