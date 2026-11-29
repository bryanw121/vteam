import { SURFACE_LABELS } from '../constants/events'
import { FEED_FILTER_COPY, FEED_WHEN_COPY } from '../constants/copy'
import type { FeedFilter, FeedWhen, SurfaceFilter } from '../types'

const TYPE_LABELS: Record<Exclude<FeedFilter, 'all'>, string> = {
  open_play: 'Open Play',
  tournament: 'Tournament',
}

/**
 * Label and active state for the Events feed's Filter pill (#423, #419).
 * Plain "Filter" when nothing is narrowed; active choices joined with " · ".
 */
export function feedFilterButtonLabel(
  filter: FeedFilter,
  surface: SurfaceFilter,
  when: FeedWhen = 'any',
): { label: string; active: boolean } {
  const parts: string[] = []
  if (filter !== 'all') parts.push(TYPE_LABELS[filter])
  if (surface !== 'any') parts.push(SURFACE_LABELS[surface])
  if (when !== 'any') parts.push(FEED_WHEN_COPY[when])
  if (parts.length === 0) return { label: FEED_FILTER_COPY.filter, active: false }
  return { label: parts.join(' · '), active: true }
}
