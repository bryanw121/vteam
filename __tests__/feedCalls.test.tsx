import React from 'react'
import { act, render } from '@testing-library/react-native'
import { __resetQueryCache, prefetchQuery } from '../lib/query'
import { __resetFeedFetch, fetchFeedMonth } from '../hooks/feed/fetch'
import { feedMonthKey, feedState } from '../hooks/feed/state'
import { attachEventCardPreviews, fetchEventCardPreviews } from '../hooks/feed/api'
import { fetchMajorCities } from '../hooks/cities/api'
import { useMyUpcomingEvents } from '../hooks/useMyUpcomingEvents'
import { monthEndIso, monthStartIso } from '../utils/monthKeys'
import type { EventWithDetails, MyUpcomingEvent } from '../types'

/**
 * Characterization tests for every Events feed Supabase call (refactor 8/12, ideas/refactor-plan.md):
 * the span request, the three queries behind it, avatar previews, waitlist places and the city list.
 * The exact chain each one sends and what happens on a `{ error }`, pinned before the calls move
 * into hooks/feed/api.ts. The move must keep every assertion unchanged. (Tags: useTags.test.tsx.)
 */

jest.mock('expo-router', () => ({ useFocusEffect: () => {} }))
jest.mock('../hooks/feed/startup', () => ({ scheduleSnapshot: jest.fn(), trackFirstPaint: jest.fn() }))
jest.mock('../lib/firstScreen', () => ({ markFeedReady: jest.fn() }))
let mockUser: { id: string } | null
jest.mock('../lib/sessionUser', () => ({ getSessionUser: () => Promise.resolve(mockUser) }))
const mockTakePrefetch = jest.fn()
jest.mock('../lib/feedPrefetch', () => ({
  hasFeedPrefetch: () => false,
  takeFeedPrefetch: (...a: unknown[]) => mockTakePrefetch(...a),
  feedPrefetchTiming: () => null,
}))

type Result = { data?: unknown; error?: { message: string; code?: string } | null }
let mockCalls: string[]
/** Answers by table or RPC name, in order; anything else gets `{ data: null, error: null }`. */
let mockQueued: Record<string, Result[]>
const mockTake = (name: string): Result => (mockQueued[name] ?? []).shift() ?? { data: null, error: null }

function mockChain(table: string): unknown {
  const proxy: unknown = new Proxy({}, {
    get(_t, prop: string) {
      if (prop === 'then') {
        return (resolve: (v: Result) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve(mockTake(table)).then(resolve, reject)
      }
      return (...args: unknown[]) => {
        mockCalls.push(`${table}.${prop}(${args.map(a => JSON.stringify(a)).join(', ')})`)
        return proxy
      }
    },
  })
  return proxy
}

jest.mock('../lib/supabase', () => ({
  readStoredSession: () => null,
  supabase: {
    from: (table: string) => mockChain(table),
    rpc: (name: string, args: unknown) => {
      mockCalls.push(`rpc:${name}(${JSON.stringify(args) ?? ''})`)
      return Promise.resolve(mockTake(name))
    },
  },
}))

const { trackFirstPaint } = jest.requireMock('../hooks/feed/startup') as { trackFirstPaint: jest.Mock }
const { markFeedReady } = jest.requireMock('../lib/firstScreen') as { markFeedReady: jest.Mock }

const NOW = new Date('2026-12-18T18:00:00Z')
const MISSING = { message: 'Could not find the function public.get_feed_span', code: 'PGRST202' }
const game = (id: string, over: Partial<EventWithDetails> = {}) =>
  ({ id, title: id, created_by: 'host', event_date: '2026-12-20T18:00:00Z', duration_minutes: 120, ...over }) as unknown as EventWithDetails
const preview = (event_id: string, user_id: string) =>
  ({ event_id, user_id, username: `@${user_id}`, first_name: 'Ana', last_name: 'Ruiz', avatar_url: null })
const face = (user_id: string) =>
  ({ user_id, profiles: { id: user_id, username: `@${user_id}`, first_name: 'Ana', last_name: 'Ruiz', avatar_url: null } })
const flush = () => act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve() })
/** The calls on one table. Month bounds read as words: they follow the device's zone, and CI runs this in four. */
const of = (table: string) => mockCalls.filter(c => c.startsWith(`${table}.`))
  .map(c => c.slice(table.length + 1).replace(monthStartIso('2026-12'), '<start of December>').replace(monthEndIso('2026-12'), '<end of December>'))

let warn: jest.SpyInstance
let error: jest.SpyInstance
beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['queueMicrotask', 'nextTick'] })
  __resetQueryCache()
  __resetFeedFetch()
  feedState.lastPreviews.clear()
  mockUser = null
  mockCalls = []
  mockQueued = {}
  jest.clearAllMocks()
  mockTakePrefetch.mockReturnValue(null)
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  error = jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  warn.mockRestore()
  error.mockRestore()
  jest.useRealTimers()
})

describe('the span request (get_feed_span)', () => {
  it('asks once for the months of one tick, with the age limit for outside sessions', async () => {
    mockQueued.get_feed_span = [{ data: { events: [game('g1')], tournaments: [], external: [], previews: [preview('g1', 'u2')] } }]
    const [dec, jan] = await Promise.all([fetchFeedMonth('2026-12'), fetchFeedMonth('2027-01')])
    expect(mockCalls).toHaveLength(1)
    const args = JSON.parse(mockCalls[0].slice('rpc:get_feed_span('.length, -1))
    expect(Object.keys(args)).toEqual(['p_start', 'p_end', 'p_external_updated_since'])
    expect(args.p_start < args.p_end).toBe(true)
    expect(new Date(args.p_external_updated_since).getTime()).toBeLessThan(NOW.getTime())
    expect(dec.map(e => [e.id, e.attendee_previews])).toEqual([['g1', [face('u2')]]])
    expect(jan).toEqual([])
    expect(trackFirstPaint).toHaveBeenCalledWith('fetch', NOW.getTime())
    expect(markFeedReady).toHaveBeenCalledTimes(1)
  })

  it('uses the request the page already made instead of asking', async () => {
    mockTakePrefetch.mockReturnValue(Promise.resolve({ events: [game('g1')], tournaments: [], external: [], previews: [] }))
    expect((await fetchFeedMonth('2026-12')).map(e => e.id)).toEqual(['g1'])
    expect(mockCalls).toEqual([])
    expect(trackFirstPaint).toHaveBeenCalledWith('prefetch')
  })

  it('asks itself when the page\'s request failed', async () => {
    mockTakePrefetch.mockReturnValue(Promise.reject(new Error('offline')))
    mockQueued.get_feed_span = [{ data: { events: [], tournaments: [], external: [], previews: [] } }]
    await fetchFeedMonth('2026-12')
    expect(mockCalls).toHaveLength(1)
  })

  it('a timeout fails at once, without asking the separate queries', async () => {
    const { TIMEOUT_MESSAGE } = jest.requireActual('../lib/serverHealth') as { TIMEOUT_MESSAGE: string }
    mockQueued.get_feed_span = [{ error: { message: `AbortError: ${TIMEOUT_MESSAGE}` } }]
    await expect(fetchFeedMonth('2026-12')).rejects.toThrow(TIMEOUT_MESSAGE)
    expect(mockCalls).toHaveLength(1)
    expect(markFeedReady).toHaveBeenCalledTimes(1)
  })

  it('a missing function is not asked for again; another error is', async () => {
    mockQueued.get_feed_span = [{ error: { message: 'boom', code: 'XX000' } }, { error: MISSING }]
    await fetchFeedMonth('2026-12')
    await fetchFeedMonth('2026-12')
    await fetchFeedMonth('2026-12')
    expect(mockCalls.filter(c => c.startsWith('rpc:get_feed_span'))).toHaveLength(2)
    expect(of('tournaments').filter(c => c.startsWith('select'))).toHaveLength(3)
  })

  it('an answer in a shape it does not know turns it off too', async () => {
    mockQueued.get_feed_span = [{ data: 'nope' }]
    await fetchFeedMonth('2026-12')
    await fetchFeedMonth('2026-12')
    expect(mockCalls.filter(c => c.startsWith('rpc:get_feed_span'))).toHaveLength(1)
  })
})

describe('the three queries behind it', () => {
  beforeEach(() => { mockQueued.get_feed_span = [{ error: MISSING }] })

  it('reads games, tournaments and outside sessions for a guest', async () => {
    await fetchFeedMonth('2026-12')
    expect({ events: of('events'), tournaments: of('tournaments'), external: of('external_sessions') }).toMatchSnapshot()
  })

  it('adds the player\'s own place when signed in', async () => {
    mockUser = { id: 'u1' }
    await fetchFeedMonth('2026-12')
    expect(of('events')).toMatchSnapshot()
  })

  it('asks for attending only when the place embed is rejected', async () => {
    mockUser = { id: 'u1' }
    mockQueued.events = [{ error: { message: 'no relationship' } }, { data: [game('g1')] }]
    expect((await fetchFeedMonth('2026-12')).map(e => e.id)).toEqual(['g1'])
    expect(of('events').filter(c => c.startsWith('select'))).toMatchSnapshot()
  })

  it('a guest\'s failed games read is thrown as is, after one try', async () => {
    const down = { message: 'down' }
    mockQueued.events = [{ error: down }]
    await expect(fetchFeedMonth('2026-12')).rejects.toBe(down)
    expect(of('events').filter(c => c.startsWith('select'))).toHaveLength(1)
  })

  it('failed tournaments or outside sessions only leave those cards out', async () => {
    mockQueued.events = [{ data: [game('g1')] }]
    mockQueued.tournaments = [{ error: { message: 't' } }]
    mockQueued.external_sessions = [{ error: { message: 'x' } }]
    expect((await fetchFeedMonth('2026-12')).map(e => e.id)).toEqual(['g1'])
    expect(warn).toHaveBeenCalledWith('[useMonthEvents] tournaments:', 't')
    expect(warn).toHaveBeenCalledWith('[useMonthEvents] external_sessions:', 'x')
  })

  it('brings the faces in a second request once the month has landed', async () => {
    mockQueued.events = [{ data: [game('g1')] }]
    mockQueued.get_event_card_attendee_previews = [{ data: [preview('g1', 'u2')] }]
    await prefetchQuery(feedMonthKey('2026-12'), () => fetchFeedMonth('2026-12'), { staleMs: 1000 })
    await flush()
    expect(mockCalls.filter(c => c.startsWith('rpc:get_event'))).toEqual(['rpc:get_event_card_attendee_previews({"p_event_ids":["g1"]})'])
    expect(feedState.lastPreviews.get('g1')).toEqual([face('u2')])
  })
})

describe('faces on game cards', () => {
  it('asks for nothing without games', async () => {
    expect((await fetchEventCardPreviews([])).size).toBe(0)
    expect(mockCalls).toEqual([])
  })

  it('an error shows no faces and never throws', async () => {
    mockQueued.get_event_card_attendee_previews = [{ error: { message: 'nope' } }]
    expect((await fetchEventCardPreviews(['g1'])).size).toBe(0)
    expect(error).toHaveBeenCalledWith('[fetchEventCardPreviews]', 'nope')
  })

  it('attaches them to games, never to tournaments', async () => {
    mockQueued.get_event_card_attendee_previews = [{ data: [preview('g1', 'u2')] }]
    const out = await attachEventCardPreviews([game('g1'), game('t1', { _isTournament: true }), game('g2')])
    expect(mockCalls).toEqual(['rpc:get_event_card_attendee_previews({"p_event_ids":["g1","g2"]})'])
    expect(out.map(e => e.attendee_previews)).toEqual([[face('u2')], [], []])
  })
})

describe('places on the waitlist', () => {
  let mine: MyUpcomingEvent[]
  function Probe({ events }: { events: EventWithDetails[] }) {
    mine = useMyUpcomingEvents(events, 'u1', NOW.getTime())
    return null
  }
  const waiting = (id: string) => game(id, { my_attendance: [{ user_id: 'u1', status: 'waitlisted' }] } as unknown as Partial<EventWithDetails>)

  it('asks for nothing when the player waits for nothing', async () => {
    render(<Probe events={[game('g1', { created_by: 'u1' })]} />)
    await flush()
    expect(mockCalls).toEqual([])
    expect(mine.map(m => [m.status, m.waitlistPosition])).toEqual([['hosting', null]])
  })

  it('counts the player\'s place in each game, oldest first', async () => {
    mockQueued.event_attendees = [{ data: [
      { event_id: 'g1', user_id: 'u9' }, { event_id: 'g2', user_id: 'u1' }, { event_id: 'g1', user_id: 'u1' }, { event_id: 'g1', user_id: 'u3' },
    ] }]
    const events = [waiting('g1'), waiting('g2')]
    render(<Probe events={events} />)
    await flush()
    expect(of('event_attendees')).toEqual([
      'select("event_id, user_id, joined_at")',
      'in("event_id", ["g1","g2"])',
      'eq("status", "waitlisted")',
      'order("joined_at", {"ascending":true})',
    ])
    expect(mine.map(m => [m.event.id, m.waitlistPosition])).toEqual([['g1', 2], ['g2', 1]])
  })

  it('an error leaves the place out, quietly', async () => {
    mockQueued.event_attendees = [{ error: { message: 'nope' } }]
    const events = [waiting('g1')]
    render(<Probe events={events} />)
    await flush()
    expect(mine.map(m => m.waitlistPosition)).toEqual([null])
    expect(error).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('the city list', () => {
  it('reads explicit columns by name', async () => {
    mockQueued.major_cities = [{ data: [{ id: 'atx' }] }]
    await expect(fetchMajorCities()).resolves.toEqual([{ id: 'atx' }])
    expect(of('major_cities')).toEqual([
      'select("id, display_name, city_name, admin_region, country_code")',
      'order("display_name", {"ascending":true})',
    ])
  })

  it('throws on an error', async () => {
    mockQueued.major_cities = [{ error: { message: 'nope' } }]
    await expect(fetchMajorCities()).rejects.toEqual({ message: 'nope' })
  })
})
