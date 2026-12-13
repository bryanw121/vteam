/**
 * How far a game is (#709): the label per unit, which coordinates count, the Distance filter's
 * reach, and that a game without coordinates is never filtered out.
 */
import { distanceLabel, feedDistances, gameCoords, kmToGame, withinKm } from '../utils/distance'
import { buildFeedSections } from '../utils/feedSections'
import { FEED_REGIONS, KM_PER_MILE, regionDistanceUnit } from '../constants/feedRegions'
import type { EventWithDetails, ExternalSession } from '../types'

const HERE = { latitude: 30.27, longitude: -97.74 }

function game(id: string, at: [number, number] | null, extra: Partial<EventWithDetails> = {}): EventWithDetails {
  return {
    id, title: id, location: 'Example Park', event_date: '2026-12-19T16:00:00Z', latitude: at?.[0] ?? null, longitude: at?.[1] ?? null,
    event_tags: [], ...extra,
  } as unknown as EventWithDetails
}

function outside(id: string, at: [number, number] | null): EventWithDetails {
  const s = { id, venue: 'Example Gym', region: 'austin', latitude: at?.[0] ?? null, longitude: at?.[1] ?? null } as unknown as ExternalSession
  return game(`external:${id}`, null, { _external: s, location: 'Example Gym' })
}

describe('distance labels (#709)', () => {
  it('reads one decimal under 10 and whole numbers above, in the city unit', () => {
    expect(distanceLabel(6.8 * KM_PER_MILE, 'mi')).toBe('6.8 mi')
    expect(distanceLabel(14.4 * KM_PER_MILE, 'mi')).toBe('14 mi')
    expect(distanceLabel(3.25, 'km')).toBe('3.3 km')
    expect(distanceLabel(42.6, 'km')).toBe('43 km')
    expect(distanceLabel(0.01, 'mi')).toBe('0.1 mi')
  })

  it('every city names its unit (a new city is configuration)', () => {
    for (const r of FEED_REGIONS) expect(['mi', 'km']).toContain(r.distanceUnit)
    expect(regionDistanceUnit('austin')).toBe('mi')
    expect(regionDistanceUnit('nowhere')).toBe('km')
  })

  it('takes a VTeam game’s or an outside session’s coordinates, and none for an outside tournament', () => {
    expect(gameCoords(game('a', [30.3, -97.7]))).toEqual([30.3, -97.7])
    expect(gameCoords(outside('s', [30.4, -97.6]))).toEqual([30.4, -97.6])
    expect(gameCoords(outside('t', null))).toBeNull()
    expect(gameCoords(game('p', [30.3, -97.7], { _program: {} as EventWithDetails['_program'] }))).toBeNull()
    expect(gameCoords(game('typed', null))).toBeNull()
  })

  it('places an older game saved by a city venue’s name by that venue', () => {
    const venue = FEED_REGIONS[0].venues[0]
    expect(gameCoords(game('old', null, { location: venue.label }))).toEqual([venue.latitude, venue.longitude])
  })

  it('knows nothing without the device location', () => {
    expect(kmToGame(null, game('a', [30.3, -97.7]))).toBeNull()
    expect(feedDistances([game('a', [30.3, -97.7])], null, 'mi').size).toBe(0)
  })

  it('labels every item with coordinates, and skips the rest', () => {
    const m = feedDistances([game('near', [30.28, -97.74]), game('typed', null), outside('s', [30.5, -97.74])], HERE, 'mi')
    expect([...m.keys()]).toEqual(['near', 'external:s'])
    expect(m.get('near')).toMatch(/^0\.\d mi$/)
    expect(m.get('external:s')).toBe('16 mi')
  })

  it('Any reaches everywhere; a choice is in the city unit', () => {
    expect(withinKm('any', 'mi')).toBeNull()
    expect(withinKm('10', 'mi')).toBeCloseTo(16.09, 1)
    expect(withinKm('10', 'km')).toBe(10)
  })
})

describe('the Distance filter in the feed (#709)', () => {
  const base = { filter: 'all' as const, surface: 'any' as const, region: 'austin', isHidden: () => false, revealed: new Set<string>() }
  const rows = [
    game('near', [30.28, -97.74]),
    game('far', [30.9, -97.74]),
    game('typed', null),
    outside('s-near', [30.3, -97.74]),
    outside('s-far', [30.9, -97.74]),
    outside('s-none', null),
  ]
  const ids = (near: Parameters<typeof buildFeedSections>[1]['near']) =>
    buildFeedSections(rows, { ...base, near }).sections.flatMap(s => s.data.map(e => e.id)).sort()

  it('drops only games known to be farther; games without coordinates always stay', () => {
    expect(ids({ here: HERE, km: withinKm('10', 'mi')! })).toEqual(['external:s-near', 'external:s-none', 'near', 'typed'])
  })

  it('changes nothing without a location or with Any', () => {
    expect(ids(null)).toHaveLength(rows.length)
    expect(ids(undefined)).toHaveLength(rows.length)
  })
})

describe('Distance in links and on this device (#709)', () => {
  const { VIEW } = require('../utils/urlViews') as typeof import('../utils/urlViews')
  const { routes } = require('../utils/routes') as typeof import('../utils/routes')
  const { parseFeedFilters } = require('../utils/feedFilters') as typeof import('../utils/feedFilters')

  it('round-trips ?within= and ignores anything else', () => {
    expect(VIEW.feed.within.parse('10')).toBe('10')
    expect(VIEW.feed.within.parse('7')).toBe('any')
    expect(VIEW.feed.within.format('any')).toBeUndefined()
    expect(String(routes.events({ within: '25', surface: 'sand' }))).toMatch(/within=25/)
  })

  it('is remembered with type and surface, and an unknown value falls back to Any', () => {
    expect(parseFeedFilters(JSON.stringify({ filter: 'all', surface: 'any', within: '5' })).within).toBe('5')
    expect(parseFeedFilters(JSON.stringify({ filter: 'all', surface: 'any', within: 'far' })).within).toBe('any')
    expect(parseFeedFilters(JSON.stringify({ filter: 'all', surface: 'any' })).within).toBe('any')
  })
})

describe('the Filter pill names the distance (#709)', () => {
  const { feedFilterButtonLabel } = require('../utils/feedFilterLabel') as typeof import('../utils/feedFilterLabel')
  it('like the surface value, and not at all for Any or without a location', () => {
    expect(feedFilterButtonLabel('all', 'any', [], { value: '10', unit: 'mi' })).toEqual({ label: '10 mi', active: true })
    expect(feedFilterButtonLabel('all', 'sand', [], { value: '5', unit: 'km' }).label).toBe('Sand · 5 km')
    expect(feedFilterButtonLabel('all', 'any', [], { value: 'any', unit: 'mi' }).active).toBe(false)
    expect(feedFilterButtonLabel('all', 'any', [], null).active).toBe(false)
  })
})
