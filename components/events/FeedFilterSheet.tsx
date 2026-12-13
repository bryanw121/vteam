import React from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { BottomSheet, Chip } from '../ui'
import { Button } from '../Button'
import { FilterChips } from './FilterChips'
import { SurfaceFilter } from './SurfaceFilter'
import { LeaguesLink } from './LeaguesLink'
import { AllTournamentsLink } from './AllTournamentsLink'
import { theme } from '../../constants'
import { FEED_FILTER_COPY } from '../../constants/copy'
import { hitV } from '../../utils/hitArea'
import { feedFilterButtonLabel } from '../../utils/feedFilterLabel'
import { DISTANCE_CHOICES } from '../../constants/feedRegions'
import type { FeedFilter, FeedFilterChip, SurfaceFilter as SurfaceFilterValue } from '../../types'
import type { FeedDistanceSection } from '../../types/feedRegion'

const PILL_HIT = hitV(36)

type FilterButtonProps = {
  filter: FeedFilter
  surface: SurfaceFilterValue
  onPress: () => void
  /** Optional extra suffix/segments (used by #419 When filter). */
  labelOverride?: { label: string; active: boolean }
}

/**
 * Pill next to the city pill on Events (#423): reads "Filter" when nothing is
 * narrowed, or the active choice ("Tournament · Sand") with a primary outline.
 */
export function FeedFilterButton({ filter, surface, onPress, labelOverride }: FilterButtonProps) {
  const { label, active } = labelOverride ?? feedFilterButtonLabel(filter, surface)
  return (
    <TouchableOpacity
      onPress={onPress}
      style={PILL_HIT}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="button"
      accessibilityLabel={active ? `${FEED_FILTER_COPY.filter}: ${label}` : FEED_FILTER_COPY.filter}
      accessibilityState={{ expanded: false }}
      testID="feed-filter-button"
    >
      <View style={[styles.pill, active && styles.pillActive]}>
        <Ionicons
          name="options-outline"
          size={15}
          color={active ? theme.colors.primaryText : theme.colors.subtext}
        />
        <Text style={[styles.pillText, active && styles.pillTextActive]}>
          {label}
        </Text>
      </View>
    </TouchableOpacity>
  )
}

type FilterSheetProps = {
  visible: boolean
  onDismiss: () => void
  chips: FeedFilterChip[]
  activeFilter: FeedFilter
  onSelectFilter: (filter: FeedFilter) => void
  surfaceFilter: SurfaceFilterValue
  onSelectSurface: (surface: SurfaceFilterValue) => void
  leaguesCount: number
  onPressLeagues: () => void
  onPressTournaments: () => void
  matchCount: number
  hasActiveFilters: boolean
  onClear: () => void
  /** Extra filter section rendered inside the sheet (e.g. When filter in #419). */
  extraSection?: React.ReactNode
  /** Distance (#709): only when the device's location is known this visit. */
  distance?: FeedDistanceSection | null
}

/**
 * Filter sheet (#423): holds Type, Surface, optional When group, and Leagues
 * link. Choices apply immediately as they are tapped; Clear resets all filters
 * and Show N games closes the sheet.
 */
export function FeedFilterSheet({
  visible,
  onDismiss,
  chips,
  activeFilter,
  onSelectFilter,
  surfaceFilter,
  onSelectSurface,
  leaguesCount,
  onPressLeagues,
  onPressTournaments,
  matchCount,
  hasActiveFilters,
  onClear,
  extraSection,
  distance,
}: FilterSheetProps) {
  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title={FEED_FILTER_COPY.sheetTitle}>
      <View style={styles.section}>
        <Text style={styles.heading}>{FEED_FILTER_COPY.typeHeading}</Text>
        <View style={styles.chipsWrap}>
          <FilterChips chips={chips} active={activeFilter} onSelect={onSelectFilter} wide bare />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.heading}>{FEED_FILTER_COPY.surfaceHeading}</Text>
        <View style={styles.chipsWrap}>
          <SurfaceFilter active={surfaceFilter} onSelect={onSelectSurface} wide bare />
        </View>
      </View>

      {distance ? (
        <View style={styles.section} testID="feed-filter-distance">
          <Text style={styles.heading}>{FEED_FILTER_COPY.distanceHeading}</Text>
          <View style={styles.chipsWrap}>
            <Chip label={FEED_FILTER_COPY.distanceAny} active={distance.value === 'any'} onPress={() => distance.onSelect('any')} testID="distance-any" />
            {DISTANCE_CHOICES.map(n => (
              <Chip
                key={n}
                label={FEED_FILTER_COPY.within(n, distance.unit)}
                variant="tint"
                active={distance.value === n}
                onPress={() => distance.onSelect(distance.value === n ? 'any' : n)}
                testID={`distance-${n}`}
              />
            ))}
          </View>
          <Text style={styles.hint}>{FEED_FILTER_COPY.distanceHint}</Text>
        </View>
      ) : null}

      {extraSection}

      {activeFilter === 'tournament' && (
        <View style={styles.linkWrap}>
          <AllTournamentsLink onPress={() => { onDismiss(); onPressTournaments() }} />
        </View>
      )}

      {leaguesCount > 0 && (
        <View style={styles.linkWrap}>
          <LeaguesLink count={leaguesCount} onPress={() => { onDismiss(); onPressLeagues() }} />
        </View>
      )}

      <View style={styles.footer}>
        <Button
          label={FEED_FILTER_COPY.clear}
          variant="secondary"
          disabled={!hasActiveFilters}
          onPress={onClear}
          style={styles.clearBtn}
          testID="feed-filter-clear"
        />
        <Button
          label={FEED_FILTER_COPY.showGames(matchCount)}
          variant="primary"
          onPress={onDismiss}
          style={styles.showBtn}
          testID="feed-filter-apply"
        />
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  pillActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primarySoft,
  },
  pillText: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.sm,
    color: theme.colors.text,
    // Wraps under 160 px: a saved filter's label can be a long club name (#605).
    maxWidth: 160,
    flexShrink: 1,
  },
  pillTextActive: {
    color: theme.colors.primaryText,
  },
  section: {
    marginBottom: theme.spacing.md,
  },
  heading: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.sm,
    color: theme.colors.subtext,
    marginBottom: theme.spacing.xs,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 10,
    rowGap: 14,
  },
  hint: {
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.sm,
    color: theme.colors.subtext,
    marginTop: theme.spacing.sm,
  },
  linkWrap: {
    marginBottom: theme.spacing.sm,
  },
  footer: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
  },
  clearBtn: {
    flex: 1,
  },
  showBtn: {
    flex: 2,
  },
})
