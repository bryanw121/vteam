/**
 * The Events feed on phones with its header riding over the list (Dec 5 2026, Instagram and Apple
 * style): the header slides away with the scroll and comes back on any scroll up, and a slim bar
 * with a small "Events." fades in while it is away. Movement in `useCollapsingHeader`, rules in
 * `utils/collapsingHeader.ts`. Native only: web gets `CollapsingFeed.web.tsx` (narrow web scrolls
 * the whole page instead), which keeps this code out of the web's first-load scripts.
 */
import React, { cloneElement, useEffect } from 'react'
import { Animated, StyleSheet, View } from 'react-native'
import { Text } from '../ui/Text'
import { TIGHT_TEXT_SCALE, TOUR_TARGETS, theme } from '../../constants'
import { useCollapsingHeader } from '../../hooks/feed/useCollapsingHeader'
import { FEED_CARD_ELEVATIONS, headerElevation } from '../../utils/collapsingHeader'
import { useTourWants } from '../../contexts/tour'
import type { CollapsingFeedProps } from '../../types'

export function CollapsingFeed({ header: headerContent, feedHeaderRef, sectionListRef, refreshControl, bottomInset, listProps }: CollapsingFeedProps) {
  const header = useCollapsingHeader()

  // The day picker scrolls a day to just under the header, and brings the header back.
  useEffect(() => {
    feedHeaderRef.current = { inset: header.height, reveal: header.reveal }
    return () => { feedHeaderRef.current = { inset: 0, reveal: null } }
  }, [header.height, header.reveal, feedHeaderRef])

  // A tour step pointing at the day strip needs it on screen.
  const tourWantsStrip = useTourWants(TOUR_TARGETS.calendar)
  useEffect(() => { if (tourWantsStrip) header.reveal() }, [tourWantsStrip, header.reveal]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    // Clipped: a hidden header would otherwise still show above the feed, in the iPhone's status-bar
    // band (the tabs layout pads the top by the safe area; iOS draws outside a view by default).
    <View style={styles.frame} testID="events-collapsing-frame">
      <Animated.SectionList
        {...listProps}
        ref={sectionListRef}
        style={styles.list}
        contentContainerStyle={{ paddingTop: header.height, paddingBottom: bottomInset }}
        scrollIndicatorInsets={{ top: header.height }}
        {...header.listProps}
        refreshControl={cloneElement(refreshControl, { progressViewOffset: header.height })}
      />
      <Animated.View
        onLayout={header.onHeaderLayout}
        style={[styles.header, { transform: [{ translateY: header.translateY }] }]}
        testID="events-collapsing-header"
        accessibilityElementsHidden={header.away}
        importantForAccessibility={header.away ? 'no-hide-descendants' : 'auto'}
      >
        {headerContent}
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.bar, { height: header.barHeight, opacity: header.barOpacity }]}>
        <Text style={styles.barTitle} maxFontSizeMultiplier={TIGHT_TEXT_SCALE} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          Events<Text style={styles.barDot}>.</Text>
        </Text>
      </Animated.View>
    </View>
  )
}

/** Above the feed cards' Android elevation (`headerElevation`). */
const HEADER_ELEVATION = headerElevation(FEED_CARD_ELEVATIONS)

const styles = StyleSheet.create({
  frame: { flex: 1, overflow: 'hidden' },
  list: { flex: 1 },
  header: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1, elevation: HEADER_ELEVATION, backgroundColor: theme.colors.background },
  bar: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, elevation: HEADER_ELEVATION + 1,
    alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background,
  },
  barTitle: { fontFamily: theme.fonts.display, fontSize: theme.font.heading.sm, color: theme.colors.text },
  barDot: { color: theme.colors.primaryText },
})
