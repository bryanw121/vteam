import { SURFACE_LABELS } from '../constants/events'
import { FEED_FILTER_COPY } from '../constants/copy'
import type { FeedFilter, FeedFilterChip, SurfaceFilter } from '../types'
import type { DistanceUnit, FeedDistance } from '../types/feedRegion'

// Sentence case, like every chip and button (#542: the Filter sheet read "Open Play").
const TYPE_LABELS: Record<Exclude<FeedFilter, 'all'>, string> = {
  open_play: 'Open play',
  tournament: 'Tournament',
}

/** The Type chips in the Events Filter sheet. No "Mine": the "You're going" rail covers it. */
export const FEED_TYPE_CHIPS: FeedFilterChip[] = [
  { id: 'all', label: 'All' },
  { id: 'open_play', label: TYPE_LABELS.open_play },
  { id: 'tournament', label: TYPE_LABELS.tournament },
]

/**
 * Label and active state for the Events feed's Filter pill (#423, #419).
 * Plain "Filter" when nothing is narrowed; active choices joined with " · ".
 */
export function feedFilterButtonLabel(
  filter: FeedFilter,
  surface: SurfaceFilter,
  /** The picked clubs and hosts, by name (#557). */
  hostNames: readonly string[] = [],
  /** The Distance filter (#709), only while the device's location is known. */
  within?: { value: FeedDistance; unit: DistanceUnit } | null,
): { label: string; active: boolean } {
  const parts: string[] = []
  if (hostNames.length === 1 && hostNames[0]) parts.push(hostNames[0])
  else if (hostNames.length) parts.push(hostNames.length === 1 ? '1 club or host' : `${hostNames.length} clubs or hosts`)
  if (filter !== 'all') parts.push(TYPE_LABELS[filter])
  if (surface !== 'any') parts.push(SURFACE_LABELS[surface])
  if (within && within.value !== 'any') parts.push(FEED_FILTER_COPY.distanceChip(within.value, within.unit))
  if (parts.length === 0) return { label: FEED_FILTER_COPY.filter, active: false }
  return { label: parts.join(' · '), active: true }
}
