import type { FEED_REGIONS } from '../constants/feedRegions'

/** A city whose outside games vteam shows (a Schelagg / Skelly region id). */
export type FeedRegionId = (typeof FEED_REGIONS)[number]['id']

/** Why the feed shows the region it shows. */
export type FeedRegionSource = 'picked' | 'home' | 'network' | 'default'

/** `useFeedCity()`: the region on screen, why, and how to change it. */
export type FeedCity = {
  region: FeedRegionId
  name: string
  source: FeedRegionSource
  /** The covered city nearest the viewer: the device's location this visit when known, else the network's ("Nearest to you"). */
  nearest: FeedRegionId | null
  pick: (region: FeedRegionId, how: 'list' | 'device') => void
  /** "Use my location": ask the device, pick the nearest city. Resolves with what happened. */
  locate: () => Promise<DeviceRegionResult>
}

export type FeedCityLineProps = { style?: import('react-native').StyleProp<import('react-native').ViewStyle> }
export type FeedCitySheetProps = { visible: boolean; onDismiss: () => void; city: FeedCity }

/** `deviceRegion`: the nearest covered city to the device, or why there isn't one. */
export type DeviceRegionResult =
  | { kind: 'region'; region: FeedRegionId }
  | { kind: 'too-far' }
  /** `refused`: the phone's permission is off, so only its Settings can turn it on. */
  | { kind: 'denied'; refused?: boolean }
  | { kind: 'unavailable' }

/** Miles or kilometres: a city's unit for how far a game is (#709, `FEED_REGIONS[].distanceUnit`). */
export type DistanceUnit = 'mi' | 'km'

/** The Events Distance filter (#709): any, or within 5 / 10 / 25 of the city's unit. */
export type FeedDistance = 'any' | '5' | '10' | '25'

/** Where the device is, rounded to about 1 km (#709); kept in memory only, never stored or sent. */
export type HereLocation = { latitude: number; longitude: number }

/** The Distance section of the Filter sheet (#709), present only when the device's location is known. */
export type FeedDistanceSection = { value: FeedDistance; unit: DistanceUnit; onSelect: (value: FeedDistance) => void }
