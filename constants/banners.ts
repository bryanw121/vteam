import type { BannerDef } from '../types'
import { APP_NAME } from './copy'
import { coveredCityNames } from './feedRegions'

/**
 * One-time banners: information a person needs once, the first time they open
 * a screen. Render one with `<OneTimeBanner banner={BANNERS.x} />`; it shows on
 * the first visit and never again (remembered on the device, and on the account
 * when signed in). To re-announce, give the entry a new `id`.
 */
export const BANNERS = {
  austinPilot: {
    id: 'austin-pilot-v2',
    // The cities come from FEED_REGIONS (#658), so a new city joins this line without a code change.
    title: `We're live in ${coveredCityNames()}!`,
    body: `Tap the city above the feed to switch. New to ${APP_NAME}?`,
    action: { label: 'Check out our tour', type: 'startTour', tourId: 'intro' },
  },
} satisfies Record<string, BannerDef>

/** Region shown when nothing says where the viewer is (see constants/feedRegions.ts). */
export { DEFAULT_FEED_REGION } from './feedRegions'
