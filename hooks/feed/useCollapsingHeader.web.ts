import { Animated } from 'react-native'
import { COLLAPSED_BAR_HEIGHT } from '../../utils/collapsingHeader'

/**
 * Web: the Events header never collapses here (narrow web scrolls the whole page, doc-scroll, so the
 * header leaves with it), so the web bundle gets this inert copy instead of the scroll machinery in
 * `useCollapsingHeader.ts` (the first-visit script budget counts every kilobyte on Events).
 */
const ZERO = new Animated.Value(0)
const noop = () => {}

export function useCollapsingHeader() {
  return {
    height: 0,
    translateY: ZERO,
    barOpacity: ZERO,
    reveal: noop,
    onHeaderLayout: noop,
    listProps: {},
    barHeight: COLLAPSED_BAR_HEIGHT,
  }
}
