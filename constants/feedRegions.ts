import { APP_NAME } from './copy'
import type { DistanceUnit, FeedDistance } from '../types/feedRegion'

/**
 * The cities whose outside games vteam shows (Schelagg / Skelly regions: `external_sessions.region`,
 * `external_programs.region`). Centers match Skelly's `config/regions/<id>/region.json`. Add a city
 * here when Skelly's feeds start carrying it; nothing else needs to change.
 *
 * Imported by `api/where.ts`, so this file stays free of React Native imports.
 */
/**
 * A venue hosts pick from the location sheet in this city (#658). Coordinates are required: they
 * put the game in its city's feed and give it a forecast and Directions. Ours come from Skelly's
 * `config/regions/<id>/venues.json` (US Census geocodes, public domain).
 */
export type FeedRegionVenue = { id: string; label: string; address: string; latitude: number; longitude: number }

type FeedRegionDef = {
  id: string
  name: string
  center: readonly [number, number]
  timeZone: string
  /** How far a game is, on cards and the Distance filter (#709): this city's unit. */
  distanceUnit: DistanceUnit
  /** Venues offered first when a host picks a place (#658); a city without any shows Recent and search only. */
  venues?: readonly FeedRegionVenue[]
  /** Book a court has this city's court calendars (#658): the Host menu offers it only here. */
  courts?: boolean
}

export const FEED_REGIONS = [
  // timeZone (#527): every game time in this city is shown in it, whatever the viewer's phone is set to.
  {
    id: 'austin', name: 'Austin', center: [30.2672, -97.7431], timeZone: 'America/Chicago', distanceUnit: 'mi', courts: true,
    venues: [
      { id: 'roots', label: 'Roots', address: '15407 Long Vista Dr Suite 100, Austin, TX 78728', latitude: 30.45395, longitude: -97.67648 },
      { id: 'volleyworld', label: 'VolleyWorld', address: '21419 Martin Ln Suite 240, Pflugerville, TX 78660', latitude: 30.48951, longitude: -97.55618 },
      { id: 'crossover', label: 'Crossover', address: '1717 Scottsdale Dr, Leander, TX 78641', latitude: 30.55084, longitude: -97.81646 },
    ],
  },
  { id: 'dallas', name: 'Dallas', center: [32.7767, -96.797], timeZone: 'America/Chicago', distanceUnit: 'mi' },
  { id: 'houston', name: 'Houston', center: [29.7604, -95.3698], timeZone: 'America/Chicago', distanceUnit: 'mi' },
] as const satisfies readonly FeedRegionDef[]

/** A city's venues for the host's location sheet (#658); none for a city without a list. */
export function regionVenues(id: string): readonly FeedRegionVenue[] {
  const r: FeedRegionDef | undefined = FEED_REGIONS.find(x => x.id === id)
  return r?.venues ?? []
}

/**
 * A configured venue by the name a game was saved with ("Roots", "roots"), in any city: older
 * games picked from the list were saved with no coordinates, so this places them (#658).
 */
export function venueByName(name: string | null | undefined): FeedRegionVenue | null {
  if (!name) return null
  const key = name.trim().toLowerCase()
  for (const r of FEED_REGIONS as readonly FeedRegionDef[]) {
    const v = r.venues?.find(x => x.id === key || x.label.toLowerCase() === key)
    if (v) return v
  }
  return null
}

/** The unit a city's distances are in (#709); km for a city not configured. */
export function regionDistanceUnit(id: string): DistanceUnit {
  const r: FeedRegionDef | undefined = FEED_REGIONS.find(x => x.id === id)
  return r?.distanceUnit ?? 'km'
}

/** The Distance filter's choices (#709), in the city's unit: "Within 5 / 10 / 25". */
export const DISTANCE_CHOICES: readonly Exclude<FeedDistance, 'any'>[] = ['5', '10', '25']

/** Kilometres in a mile. */
export const KM_PER_MILE = 1.609344

/**
 * The device's position is rounded to this many decimals of a degree before the app keeps it
 * (#709): 2 decimals is about 1 km, enough to say "6.8 mi" and too coarse to pin a home.
 */
export const HERE_DECIMALS = 2

/** The cities with Book a court's calendars (#658). */
export function courtRegions(): readonly FeedRegionDef[] {
  return (FEED_REGIONS as readonly FeedRegionDef[]).filter(r => r.courts)
}

/** "Austin, Dallas and Houston": the covered cities, for copy that names them (#658). */
export function coveredCityNames(): string {
  const names = FEED_REGIONS.map(r => r.name)
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** Region shown when nothing says where the viewer is. */
export const DEFAULT_FEED_REGION = 'austin'

/** "Nearest city" reaches this far from a region's center (about 100 miles): its surroundings, not the next metro. */
export const NEAREST_REGION_MAX_KM = 160

/** `GET /api/where` → `{ region }` (the Edge function in `api/where.ts`). */
export const WHERE_API_PATH = '/api/where'
export const WHERE_CLIENT_TIMEOUT_MS = 4_000
/** How long "Use my location" waits for the device. */
export const DEVICE_LOCATION_TIMEOUT_MS = 10_000
/** A device position older than this is asked for again (it was 10 minutes, which outlasted a drive). */
export const DEVICE_LOCATION_MAX_AGE_MS = 60_000

export const FEED_CITY_COPY = {
  line: 'Games around',
  change: 'Change',
  sheetTitle: 'Show games around',
  nearest: 'Nearest to you',
  useLocation: 'Use my location',
  locating: 'Finding you…',
  note: "Your location is used once to pick the nearest city. It isn't saved.",
  tooFar: `You're not near a city ${APP_NAME} covers yet. Pick one from the list.`,
  denied: "Couldn't get your location. Pick a city from the list.",
} as const
