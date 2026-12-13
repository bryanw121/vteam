/**
 * How far a game is from the viewer (#709), pure. Coordinates: a VTeam game's venue (or, for
 * games saved by a city venue's name before #658, that venue's), an outside session's venue from
 * Skelly. Tournaments from Skelly's programs carry none. The unit is the city's
 * (`FEED_REGIONS[].distanceUnit`), so a km city is configuration.
 */
import { KM_PER_MILE, venueByName } from '../constants/feedRegions'
import { kmBetween } from './feedRegion'
import type { EventWithDetails } from '../types'
import type { DistanceUnit, FeedDistance, HereLocation } from '../types/feedRegion'

/** A feed item's [lat, lng], or null when it has none. */
export function gameCoords(event: Pick<EventWithDetails, 'latitude' | 'longitude' | 'location' | '_external' | '_program'>): [number, number] | null {
  if (event._program) return null
  const lat = event._external ? event._external.latitude : event.latitude
  const lng = event._external ? event._external.longitude : event.longitude
  if (typeof lat === 'number' && typeof lng === 'number') return [lat, lng]
  if (event._external) return null
  const venue = venueByName(event.location)
  return venue ? [venue.latitude, venue.longitude] : null
}

/** Kilometres from `here` to the game, or null when either place is unknown. */
export function kmToGame(here: HereLocation | null, event: Parameters<typeof gameCoords>[0]): number | null {
  if (!here) return null
  const at = gameCoords(event)
  return at ? kmBetween([here.latitude, here.longitude], at) : null
}

/** "0.4 mi", "6.8 mi", "14 mi" (or km): one decimal under 10, whole numbers above. */
export function distanceLabel(km: number, unit: DistanceUnit): string {
  const n = unit === 'mi' ? km / KM_PER_MILE : km
  const shown = n < 10 ? (Math.round(n * 10) / 10).toFixed(1) : String(Math.round(n))
  return `${shown === '0.0' ? '0.1' : shown} ${unit}`
}

/** The Distance filter's reach in km, or null for Any. */
export function withinKm(within: FeedDistance, unit: DistanceUnit): number | null {
  if (within === 'any') return null
  return unit === 'mi' ? Number(within) * KM_PER_MILE : Number(within)
}

/** Item id → "6.8 mi" for the items with a known distance (the cards' venue line). */
export function feedDistances(events: readonly EventWithDetails[], here: HereLocation | null, unit: DistanceUnit): Map<string, string> {
  const out = new Map<string, string>()
  if (!here) return out
  for (const e of events) {
    const km = kmToGame(here, e)
    if (km != null) out.set(e.id, distanceLabel(km, unit))
  }
  return out
}
