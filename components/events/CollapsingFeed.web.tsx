import type { CollapsingFeedProps } from '../../types'

/**
 * Web never collapses the Events header (narrow web scrolls the whole page, so the header leaves
 * with it), and `EventsFeedMobile` never renders this there. This empty copy keeps the native
 * `CollapsingFeed.tsx` and its scroll machinery out of the web's first-load scripts.
 */
export function CollapsingFeed(_props: CollapsingFeedProps) {
  return null
}
