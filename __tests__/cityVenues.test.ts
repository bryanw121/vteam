import { FEED_REGIONS, courtRegions, coveredCityNames, regionVenues, venueByName } from '../constants/feedRegions'
import { gameInFeedRegion, nearestFeedRegion } from '../utils/feedRegion'
import { createMenuFor } from '../utils/navShell'
import { CREATE_MENU } from '../constants/navigation'

// #658: the host's venue list, the pilot copy and Book a court come from the viewer's city.
// Before it, every host in every city got three Austin gyms, saved without coordinates, so a
// Roots game showed in the Dallas and Houston feeds too.

describe("each city's venues", () => {
  const all = FEED_REGIONS.flatMap(r => regionVenues(r.id).map(v => ({ region: r.id, v })))

  it('have coordinates inside their own city, so a picked venue lands in that feed', () => {
    for (const { region, v } of all) {
      expect([v.id, Number.isFinite(v.latitude) && Number.isFinite(v.longitude)]).toEqual([v.id, true])
      expect([v.id, nearestFeedRegion(v.latitude, v.longitude)]).toEqual([v.id, region])
    }
  })

  it('have ids unique across cities (venueByName looks in every city)', () => {
    const ids = all.map(x => x.v.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it("show only the viewer's city: none of Austin's in Dallas", () => {
    expect(regionVenues('austin').map(v => v.id)).toEqual(['roots', 'volleyworld', 'crossover'])
    expect(regionVenues('dallas')).toEqual([])
    expect(regionVenues('nowhere')).toEqual([])
  })

  it('places games saved from the list before #658 (no coordinates) by their venue', () => {
    expect(venueByName('roots')?.label).toBe('Roots')
    expect(venueByName(' Roots ')?.id).toBe('roots')
    expect(venueByName('Somewhere else')).toBeNull()
    const old = { latitude: null, longitude: null, location: 'Roots' }
    expect(gameInFeedRegion(old, 'austin')).toBe(true)
    expect(gameInFeedRegion(old, 'dallas')).toBe(false)
    // A typed address still can't be placed: it shows everywhere, as before.
    expect(gameInFeedRegion({ latitude: null, longitude: null, location: '123 Main St' }, 'dallas')).toBe(true)
  })
})

describe('copy and Book a court follow the configured cities', () => {
  it('names every covered city', () => {
    const names: string[] = FEED_REGIONS.map(r => r.name)
    expect(coveredCityNames()).toBe(`${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)
  })

  it('offers Book a court only in a city with court calendars', () => {
    expect(courtRegions().map(r => r.id)).toEqual(['austin'])
    expect(createMenuFor(CREATE_MENU, true).map(o => o.label)).toContain('Book a court')
    expect(createMenuFor(CREATE_MENU, false).map(o => o.label)).toEqual(['New game', 'Tournament', 'My templates'])
  })
})
