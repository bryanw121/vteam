import { readFileSync } from 'fs'
import { join } from 'path'
import { cleanPlaceSlug, gameIsHere, isPlace, placeLine, placePattern, placePreviewMeta, placesNamed, placeTown } from '../utils/place'
import { placeSlug } from '../utils/placeSlug'
import { usualWeek } from '../hooks/place/rules'
import { fetchPlaceGames } from '../hooks/place/api'
import { routes } from '../utils/routes'
import { isProtectedPath } from '../utils/authGate'
import type { ExternalSession } from '../types'

jest.mock('../lib/sentry', () => ({ Sentry: { captureException: jest.fn() } }))
jest.mock('../hooks/feed/api', () => ({ attachEventCardPreviews: async (x: unknown) => x }))
let mockCalls: string[]
let mockQueued: Record<string, { data?: unknown; error?: unknown }[]>
jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const chain: unknown = new Proxy({}, {
        get: (_t, prop: string) => prop === 'then'
          ? (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve((mockQueued[table] ?? []).shift() ?? { data: [], error: null }).then(ok, bad)
          : (...a: unknown[]) => { mockCalls.push(`${table}.${prop}(${a.map(x => JSON.stringify(x)).join(',')})`); return chain },
      })
      return chain
    },
  },
}))
beforeEach(() => { mockCalls = []; mockQueued = {} })

const CHICAGO = 'America/Chicago'
let n = 0
const session = (o: Partial<ExternalSession>): ExternalSession => ({
  id: `s${++n}`, source_id: 'gym', region: 'houston', title: 'Open Gym', venue: 'Northside Volley', city: 'Houston', surface: 'indoor',
  session_type: 'Open play', level: null, price: null, starts_at: '2026-12-16T02:30:00Z', ends_at: null, signup_url: null, signup_label: null,
  note: null, verified_at: '2026-12-15', latitude: 29.8, longitude: -95.4, ...o,
} as ExternalSession)

describe('a place is its name', () => {
  it.each([
    ['The Crossover', 'crossover'],
    ['Crossover', 'crossover'],
    ['Volleyworld (Pflugerville)', 'volleyworld-pflugerville'],
    ['Gus’s  Gym / North', 'gus-s-gym-north'],
    ['Café Vóley', 'café-vóley'],
    ['The', 'the'],
    ['', ''],
  ])('%s → %s', (name, slug) => {
    expect(placeSlug(name)).toBe(slug)
    // The address survives the trip: built, encoded, read back.
    if (slug) expect(cleanPlaceSlug(decodeURIComponent(routes.place('austin', slug).split('/')[3]))).toBe(slug)
  })

  it('finds every spelling, then keeps only that place', () => {
    expect(placePattern('volleyworld-pflugerville')).toBe('%volleyworld%pflugerville%')
    expect(isPlace('The Northside Volley', 'northside-volley')).toBe(true)
    expect(isPlace('Northside Volley Annex', 'northside-volley')).toBe(false)
    expect(isPlace('', '')).toBe(false)
    expect(cleanPlaceSlug('%_*,()')).toBe('')
    expect(cleanPlaceSlug(undefined)).toBe('')
  })

  it('a vteam game is there by distance, or by name when it has no coordinates', () => {
    const at = { latitude: 29.8, longitude: -95.4 }
    expect(gameIsHere({ location: 'Court 3', latitude: 29.8005, longitude: -95.4 }, 'northside-volley', at)).toBe(true)
    expect(gameIsHere({ location: 'Northside Volley', latitude: 29.9, longitude: -95.4 }, 'northside-volley', at)).toBe(false)
    expect(gameIsHere({ location: 'northside volley', latitude: null, longitude: null }, 'northside-volley', at)).toBe(true)
  })

  it('says where it is with what is known', () => {
    const at = { latitude: 29.8, longitude: -95.4 }
    expect(placeLine('Houston', at, null, 'mi', ['Indoor'])).toBe('Houston · Indoor')
    expect(placeLine('Houston', at, { latitude: 29.9, longitude: -95.4 }, 'mi', ['Indoor', 'Sand'])).toBe('Houston · 6.9 mi · Indoor, Sand')
    expect(placeLine(null, null, null, 'km', [])).toBe('')
  })

  // Live on Dec 15 2026 the first shared link read "Volleyworld (Pflugerville), Pflugerville".
  it('never says the town twice', () => {
    expect(placeTown('Volleyworld (Pflugerville)', 'Pflugerville')).toBeNull()
    expect(placeTown('Houston Stars', 'Houston')).toBe('Houston')
    expect(placeTown('Rec Center', null)).toBeNull()
    const row = session({ venue: 'Volleyworld (Pflugerville)', city: 'Pflugerville' })
    expect(placePreviewMeta([row]).title).toBe('Volleyball at Volleyworld (Pflugerville)')
    expect(placesNamed([row], 'volley')[0].city).toBeNull()
  })

  it('Search lists each matching place once', () => {
    const rows = [session({}), session({ title: 'Coed' }), session({ venue: 'Rec Center' }), session({ region: 'austin', city: 'Austin' })]
    expect(placesNamed(rows, 'north').map(p => `${p.region}/${p.slug}`)).toEqual(['houston/northside-volley', 'austin/northside-volley'])
    expect(placesNamed(rows, '  ')).toEqual([])
  })
})

describe('a usual week', () => {
  // Tue Dec 15 8:30 PM in Chicago is Wed Dec 16 02:30 UTC.
  const weekly = (o: Partial<ExternalSession>, first: string) => [0, 7].map(d => session({ ...o, starts_at: new Date(Date.parse(first) + d * 86_400_000).toISOString() }))

  it('lists what repeats, Monday first, in the place\'s zone', () => {
    const rows = [...weekly({ title: 'Sunday Sets' }, '2026-12-20T23:00:00Z'), ...weekly({ title: 'Coed', price: '$12' }, '2026-12-16T02:30:00Z'), session({ title: 'One-off clinic', starts_at: '2026-12-17T02:30:00Z' })]
    expect(usualWeek(rows, CHICAGO).map(s => [s.day, s.title, s.time, s.price])).toEqual([['Tue', 'Coed', '8:30 PM', '$12'], ['Sun', 'Sunday Sets', '5:00 PM', null]])
    expect(usualWeek(rows, 'Europe/London')[0]).toMatchObject({ day: 'Wed', time: '2:30 AM' })
  })

  it('a slot two sources list shows once, the one with a price; two sessions from one source both show', () => {
    const wed = '2026-12-17T01:00:00Z'
    const rows = [...weekly({ title: 'Adult Open Gym' }, wed), ...weekly({ title: 'Open Gym w/ coach', source_id: 'reclub', price: '$10' }, wed), ...weekly({ title: 'Coed' }, '2026-12-16T02:30:00Z')]
    expect(usualWeek(rows, CHICAGO).map(s => s.title)).toEqual(['Coed', 'Open Gym w/ coach'])
    const same = [...weekly({ title: 'Court 1' }, wed), ...weekly({ title: 'Court 2' }, wed)]
    expect(usualWeek(same, CHICAGO).map(s => s.title)).toEqual(['Court 1', 'Court 2'])
    // Neither has a price: still one, whichever way round they come.
    const tie = [...weekly({ title: 'A' }, wed), ...weekly({ title: 'B', source_id: 'reclub' }, wed), ...weekly({ title: 'Coed' }, '2026-12-16T02:30:00Z')]
    expect(usualWeek(tie, CHICAGO)).toHaveLength(2)
    expect(usualWeek([...tie].reverse(), CHICAGO).map(s => s.title)).toEqual(usualWeek(tie, CHICAGO).map(s => s.title))
  })

  it('one repeating night is no week: the list says it', () => {
    expect(usualWeek(weekly({}, '2026-12-16T02:30:00Z'), CHICAGO)).toEqual([])
    expect(usualWeek([], CHICAGO)).toEqual([])
  })
})

describe('fetchPlaceGames', () => {
  const NOW = Date.parse('2026-12-15T18:00:00Z')

  it('reads that region\'s sessions there and the vteam games by name or near it', async () => {
    mockQueued = {
      external_sessions: [{ data: [session({}), session({ venue: 'Northside Volley Annex' }), session({ verified_at: '2026-11-01' })], error: null }],
      events: [{ data: [{ id: 'e1', location: 'Court 3', latitude: 29.8, longitude: -95.4 }, { id: 'far', location: 'Other', latitude: 29.8014, longitude: -95.4024 }], error: null }],
    }
    const r = await fetchPlaceGames('houston', 'northside-volley', 'u1', NOW)
    expect(r.sessions).toHaveLength(1)
    expect(r).toMatchObject({ name: 'Northside Volley', city: 'Houston', at: { latitude: 29.8, longitude: -95.4 } })
    expect(r.events.map(e => e.id)).toEqual(['e1'])
    expect(mockCalls).toEqual(expect.arrayContaining([
      'external_sessions.eq("region","houston")', 'external_sessions.ilike("venue","%northside%volley%")', 'external_sessions.eq("canceled",false)',
      'events.is("cancelled_at",null)', 'events.eq("my_attendance.user_id","u1")',
    ]))
    expect(mockCalls.find(c => c.startsWith('events.or('))).toMatch(/^events\.or\("location\.ilike\.\*northside\*volley\*,and\(latitude\.gte/)
  })

  it('a guest reads no attendance, and an error throws', async () => {
    await fetchPlaceGames('houston', 'northside-volley', null, NOW)
    expect(mockCalls.some(c => c.includes('my_attendance'))).toBe(false)
    mockQueued = { external_sessions: [{ data: null, error: { message: 'nope' } }] }
    await expect(fetchPlaceGames('houston', 'northside-volley', null, NOW)).rejects.toEqual({ message: 'nope' })
  })
})

describe('the route', () => {
  it('is public, and opens on a reload', () => {
    expect(routes.place('houston', 'northside-volley', 'session')).toBe('/place/houston/northside-volley?from=session')
    expect(isProtectedPath('/place/houston/northside-volley')).toBe(false)
    const serve = JSON.parse(readFileSync(join(__dirname, '..', 'public/serve.json'), 'utf8')) as { rewrites: { source: string; destination: string }[] }
    expect(serve.rewrites).toContainEqual({ source: '/place/:region/:slug', destination: '/place/[region]/[slug].html' })
  })
})
