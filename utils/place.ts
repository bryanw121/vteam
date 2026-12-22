import { distanceLabel } from './distance'
import { kmBetween } from './feedRegion'
import { GENERIC_PREVIEW } from './eventShare'
import { placeSlug } from './placeSlug'
import type { EventPreviewMeta, ExternalSession } from '../types'
import type { DistanceUnit, HereLocation } from '../types/feedRegion'

/**
 * A place to play (#724), known by its name in a city: Skelly sends venue names, not ids. Pure and
 * free of React Native: `api/` uses it for the link preview.
 */

/** A slug as it can arrive in an address, or '' when it isn't one. */
export function cleanPlaceSlug(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length > 120) return ''
  return placeSlug(raw)
}

/** A `like` pattern that finds every spelling of the slug; `isPlace` then keeps only exact ones. */
export function placePattern(slug: string, wildcard: '%' | '*' = '%'): string {
  return `${wildcard}${slug.split('-').join(wildcard)}${wildcard}`
}

export function isPlace(name: string | null | undefined, slug: string): boolean {
  return !!slug && placeSlug(name) === slug
}

/** Two games this close are at the same place. */
export const SAME_PLACE_KM = 0.15

/** Whether a vteam game is here: within 150 m, or, when a side has no coordinates, by its name. */
export function gameIsHere(
  game: { location: string | null; latitude?: number | null; longitude?: number | null },
  slug: string,
  at: { latitude: number; longitude: number } | null,
): boolean {
  if (at && game.latitude != null && game.longitude != null) {
    return kmBetween([at.latitude, at.longitude], [game.latitude, game.longitude]) <= SAME_PLACE_KM
  }
  return isPlace(game.location, slug)
}

/** The place's town, or null when its name already ends with it: "Volleyworld (Pflugerville)" needs no "Pflugerville" after it. */
export function placeTown(name: string | null | undefined, city: string | null | undefined): string | null {
  const town = placeSlug(city)
  if (!town) return null
  return `-${placeSlug(name)}`.endsWith(`-${town}`) ? null : city ?? null
}

/** "Austin · 6.8 mi · Indoor": what is known, nothing else. */
export function placeLine(city: string | null, at: { latitude: number; longitude: number } | null, here: HereLocation | null, unit: DistanceUnit, surfaces: readonly string[]): string {
  const far = here && at ? distanceLabel(kmBetween([here.latitude, here.longitude], [at.latitude, at.longitude]), unit) : null
  return [city, far, surfaces.length ? surfaces.join(', ') : null].filter(Boolean).join(' · ')
}

/** The places among these sessions whose name has the search in it, each once. */
export function placesNamed(sessions: readonly Pick<ExternalSession, 'venue' | 'region' | 'city'>[], query: string): { region: string; slug: string; name: string; city: string | null }[] {
  const q = placeSlug(query)
  if (!q) return []
  const found = new Map<string, { region: string; slug: string; name: string; city: string | null }>()
  for (const s of sessions) {
    const slug = placeSlug(s.venue)
    if (slug.includes(q) && !found.has(`${s.region}/${slug}`)) found.set(`${s.region}/${slug}`, { region: s.region, slug, name: s.venue, city: placeTown(s.venue, s.city) })
  }
  return [...found.values()]
}

/** Link preview for `/place/<region>/<slug>` (#724): the place and what's on, or the generic card when nothing is. */
export function placePreviewMeta(games: readonly Pick<ExternalSession, 'venue' | 'city' | 'title'>[]): EventPreviewMeta {
  if (!games.length) return GENERIC_PREVIEW
  const { venue } = games[0]
  const city = placeTown(venue, games[0].city)
  const titles = [...new Set(games.map(g => g.title.trim()))].slice(0, 3)
  return {
    state: 'upcoming',
    title: `Volleyball at ${city ? `${venue}, ${city}` : venue}`,
    description: `${games.length === 1 ? '1 game' : `${games.length} games`} coming up: ${titles.join(', ')}.`,
    imageAlt: venue,
  }
}
