import { DEFAULT_FEED_REGION, FEED_REGIONS, NEAREST_REGION_MAX_KM, venueByName } from '../constants/feedRegions'
import type { FeedRegionId, FeedRegionSource } from '../types/feedRegion'

/**
 * Which city's outside games a viewer sees. Pure, and free of React Native imports (the Edge
 * function `api/where.ts` uses it too).
 */

const RAD = Math.PI / 180

/** Great-circle distance in km between two [lat, lng] points. */
export function kmBetween(a: readonly [number, number], b: readonly [number, number]): number {
  const dLat = (b[0] - a[0]) * RAD
  const dLng = (b[1] - a[1]) * RAD
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

export function isFeedRegion(id: unknown): id is FeedRegionId {
  return typeof id === 'string' && FEED_REGIONS.some(r => r.id === id)
}

/** The covered city nearest to a point, when one is within reach; else null. */
export function nearestFeedRegion(lat: unknown, lng: unknown, maxKm: number = NEAREST_REGION_MAX_KM): FeedRegionId | null {
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  let best: { id: FeedRegionId; km: number } | null = null
  for (const r of FEED_REGIONS) {
    const km = kmBetween(r.center, [lat, lng])
    if (km <= maxKm && (!best || km < best.km)) best = { id: r.id, km }
  }
  return best?.id ?? null
}

/** Schelagg region slug for a city name: "Austin" -> "austin", "San Antonio" -> "san-antonio". */
export function regionSlug(cityName: string): string {
  return cityName.trim().toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

/** "Dallas" for 'dallas'; the slug itself, title-cased, for a region this build doesn't list. */
export function feedRegionName(id: string): string {
  return FEED_REGIONS.find(r => r.id === id)?.name ?? id.replace(/-/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase())
}

/**
 * The region to show, and why. In order: what this device picked (the sheet, or "Use my
 * location"); the profile's home city when it is a covered city; the covered city nearest the
 * viewer's network (`/api/where`); Austin.
 */
export function resolveFeedRegion(input: { picked?: string | null; homeCity?: string | null; located?: string | null }): { region: FeedRegionId; source: FeedRegionSource } {
  if (isFeedRegion(input.picked)) return { region: input.picked, source: 'picked' }
  const home = input.homeCity ? regionSlug(input.homeCity) : null
  if (isFeedRegion(home)) return { region: home, source: 'home' }
  if (isFeedRegion(input.located)) return { region: input.located, source: 'network' }
  return { region: DEFAULT_FEED_REGION, source: 'default' }
}

/** A stored pick → region id, or null when it's missing, corrupt or no longer a covered city. */
export function parseStoredRegion(raw: string | null | undefined): FeedRegionId | null {
  return parseStoredPick(raw)?.region ?? null
}

/**
 * The saved pick and how it was made. `device` ("Use my location") means "follow where I am":
 * it is checked again on each visit, so someone who drove from Dallas to Austin sees Austin
 * (Nov 30 2026: a location pick stayed Dallas for good). Older saves have no `how`: a list pick.
 */
export function parseStoredPick(raw: string | null | undefined): { region: FeedRegionId; how: 'list' | 'device' } | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as { region?: unknown; how?: unknown } | null
    if (!v || !isFeedRegion(v.region)) return null
    return { region: v.region, how: v.how === 'device' ? 'device' : 'list' }
  } catch {
    return null
  }
}

/**
 * Whether a vteam game belongs in a city's feed (Bryan, Dec 5 2026: a Dallas player saw Austin
 * games first). Its city is the covered city nearest its venue, so a new city is configuration
 * (constants/feedRegions.ts). A game without coordinates (a typed address) can't be placed and
 * shows everywhere; one far from every covered city shows nowhere. The viewer's own games always
 * show (the caller checks that).
 */
export function gameInFeedRegion(game: { latitude?: number | null; longitude?: number | null; location?: string | null }, region: string): boolean {
  // Games picked from a city's venue list before #658 were saved without coordinates: place them by the venue's.
  const venue = game.latitude == null || game.longitude == null ? venueByName(game.location) : null
  const lat = game.latitude ?? venue?.latitude
  const lng = game.longitude ?? venue?.longitude
  if (lat == null || lng == null) return true
  return nearestFeedRegion(lat, lng) === region
}

/**
 * What to do about the device's location when vteam opens (Bryan, Dec 5 2026: "check location on
 * load to load the relevant games"). A city picked from the list is the player's choice: leave it.
 * Otherwise read the location (it then outranks the home city and the network's guess): ask the
 * first time on this device, and after that only read it when already allowed, so the prompt
 * never comes back on every open. A location pick is always re-checked (silently); automated
 * browsers skip the rest, since their tests set the city.
 */
export function locateOnOpen(input: { how: 'list' | 'device' | null; askedBefore: boolean; automated: boolean }): 'skip' | 'silent' | 'ask' {
  if (input.how === 'list') return 'skip'
  if (input.how === 'device') return 'silent'
  if (input.automated) return 'skip'
  return input.askedBefore ? 'silent' : 'ask'
}
