import React from 'react'
import { act, render } from '@testing-library/react-native'
import { __resetQueryCache, getQueryData, setQueryData } from '../lib/query'
import { toast } from '../lib/toast'
import { eventKeys } from '../hooks/event/keys'
import { useEventAttendance } from '../hooks/event/useEventAttendance'
import { useCohosts } from '../hooks/event/useCohosts'
import { useCourtQueue } from '../hooks/event/useCourtQueue'
import { useDeleteEvent } from '../hooks/event/useDeleteEvent'
import { useEventBringList } from '../hooks/event/useEventBringList'
import { useEventCheers } from '../hooks/event/useEventCheers'
import { useEventComments } from '../hooks/event/useEventComments'
import { useEventPayments } from '../hooks/event/useEventPayments'
import { useEventTeams } from '../hooks/event/useEventTeams'
import { useMyDenialReason } from '../hooks/event/useMyDenialReason'
import { useMyTeamSpot } from '../hooks/event/useMyTeamSpot'
import { usePaymentLinked, usePayToJoin } from '../hooks/event/usePayToJoin'
import { useMyGameRecap } from '../hooks/useMyGameRecap'
import { useHostNextGame } from '../hooks/useHostNextGame'
import type { BringItem, CourtQueue, EventData, PayToJoinApi, Profile } from '../types'

/**
 * Characterization tests for every Supabase call the game page makes through its own hooks
 * (refactor 9/12, ideas/refactor-plan.md): who is in, requests, guests, co-hosts, teams, court
 * queue, cheers, comments, payments, pay to join, what to bring, the recap. The exact chain each
 * one sends, what comes back, and what an `{ error }` does, pinned through the hooks before the
 * calls move into api modules. The move must keep every assertion and snapshot unchanged.
 */

jest.mock('expo-router', () => ({ useFocusEffect: () => {}, useRouter: () => mockRouter }))
const mockRouter = { replace: jest.fn(), push: jest.fn() }
jest.mock('../lib/openTab', () => ({ openTab: jest.fn() }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../lib/openCheckout', () => ({ openCheckout: jest.fn(() => Promise.resolve()) }))
jest.mock('../lib/payHoldReminders', () => ({ scheduleHoldReminders: jest.fn(), clearHoldReminders: jest.fn() }))
jest.mock('../lib/sentry', () => ({ Sentry: { addBreadcrumb: jest.fn(), captureException: jest.fn() } }))
jest.mock('../hooks/useRequireSignIn', () => ({ useRequireSignIn: () => () => true, useGoToSignIn: () => jest.fn() }))
jest.mock('../contexts/session', () => ({
  useSession: () => ({ userId: 'me', isGuest: false, loading: false, session: { user: { email: 'me@example.com' } } }),
}))
let mockBindings: { table: string; event: string; filter: string; handler: (p: unknown) => void }[] = []
jest.mock('../lib/realtime', () => ({ useRealtimeChannel: (_t: string | null, b: never[]) => { mockBindings = b } }))

type Result = { data?: unknown; error?: { message: string; code?: string } | null; count?: number }
let mockCalls: string[]
/** Answers by table or RPC name, in order; anything else gets `{ data: null, error: null }`. */
let mockQueued: Record<string, Result[]>
/** What a table answers once its queue is empty. */
let mockAlways: Record<string, Result>
const mockTake = (name: string): Result => (mockQueued[name] ?? []).shift() ?? mockAlways[name] ?? { data: null, error: null }

/** One chained query is one line: `event_cohosts.insert({...}).select("...").single()`. */
function mockChain(table: string): unknown {
  const at = mockCalls.push(table) - 1
  const proxy: unknown = new Proxy({}, {
    get(_t, prop: string) {
      if (prop === 'then') {
        return (resolve: (v: Result) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve(mockTake(table)).then(resolve, reject)
      }
      return (...args: unknown[]) => {
        mockCalls[at] += `.${prop}(${args.map(a => JSON.stringify(a)).join(', ')})`
        return proxy
      }
    },
  })
  return proxy
}
jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => mockChain(table),
    rpc: (name: string, args: unknown) => {
      mockCalls.push(`rpc:${name}(${JSON.stringify(args) ?? ''})`)
      return Promise.resolve(mockTake(name))
    },
    functions: {
      invoke: (name: string, args: unknown) => {
        mockCalls.push(`fn:${name}(${JSON.stringify(args)})`)
        return Promise.resolve(mockTake(name))
      },
    },
  },
}))

const NOW = new Date('2026-12-19T18:00:00Z')
const DOWN = { message: 'down', code: 'XX000' }
const flush = () => act(async () => { for (let i = 0; i < 40; i++) await Promise.resolve() })

/** Mounts a hook and returns its latest value on each read. */
function mount<T>(hook: () => T): { readonly now: T; unmount: () => void } {
  let value: T
  function Probe() { value = hook(); return null }
  const r = render(<Probe />)
  return { get now() { return value }, unmount: () => r.unmount() }
}
/** Runs an action on a settled hook and returns only the calls it made. */
async function callsOf(fn: () => unknown): Promise<string[]> {
  mockCalls = []
  await act(async () => { void fn() })
  await flush()
  return mockCalls
}

const person = (id: string) => ({ id, username: id, first_name: id, last_name: 'X', avatar_url: null, selected_border: null, position: [], skill_level: null, created_at: '' })
const row = (user_id: string, status = 'attending', over = {}) =>
  ({ event_id: 'e1', user_id, joined_at: '2026-12-01T00:00:00Z', team_number: null, team_pinned: false, status, profiles: person(user_id), ...over })
const guest = (id: string) => ({ id, event_id: 'e1', added_by: 'me', first_name: 'Gus', last_name: 'T', status: 'attending', team_number: null, team_pinned: false })
const game = (rows: unknown[] = [], max = 4) => ({ id: 'e1', created_by: 'host', title: 'Friday Open Play', event_date: '2026-12-20T18:00:00Z', max_attendees: max, event_attendees: rows })

function eventData(rows: ReturnType<typeof row>[] = [], guests: ReturnType<typeof guest>[] = [], max = 4): EventData {
  const event = game(rows, max)
  setQueryData(eventKeys.root('e1'), event)
  setQueryData(eventKeys.guests('e1'), guests)
  setQueryData(eventKeys.cohosts('e1'), [{ user_id: 'co1' }])
  setQueryData(eventKeys.comments('e1'), { rows: [], hasEarlier: false })
  const attendingRows = rows.filter(r => r.status === 'attending')
  return {
    id: 'e1', userId: 'me', event, viewerProfile: person('me'), cohosts: [{ user_id: 'co1' }], comments: [],
    roster: { rows, attendingRows, attendingGuests: guests, attendees: attendingRows.map(r => r.profiles) },
  } as unknown as EventData
}
const statuses = () => (getQueryData<{ event_attendees: { user_id: string; status: string }[] }>(eventKeys.root('e1'))?.event_attendees ?? []).map(r => `${r.user_id}:${r.status}`)

let show: jest.SpyInstance
let error: jest.SpyInstance
beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['queueMicrotask', 'nextTick'] })
  __resetQueryCache()
  mockCalls = []
  mockQueued = {}
  mockAlways = {}
  mockBindings = []
  jest.clearAllMocks()
  show = jest.spyOn(toast, 'show').mockImplementation(() => 0)
  error = jest.spyOn(toast, 'error').mockImplementation(() => 0)
})
afterEach(() => { jest.useRealTimers() })
const toasted = () => [...show.mock.calls.map(c => c[0].message), ...error.mock.calls.map(c => c[0])]

describe('who is in', () => {
  it('each thing the viewer does to their own spot', async () => {
    const data = eventData()
    const h = mount(() => useEventAttendance(data))
    const out: Record<string, string[]> = {}
    for (const action of ['join', 'joinWaitlist', 'requestToJoin', 'rerequest', 'leave', 'leaveWaitlist', 'cancelRequest'] as const) {
      out[action] = await callsOf(() => h.now[action]())
    }
    expect(out).toMatchSnapshot()
  })

  it('a paid join reads the hold before it says the player is in', async () => {
    const data = eventData()
    mockQueued.event_attendees = [{ data: row('me') }]
    mockQueued.event_payment_holds = [{ data: { id: 'h1' } }]
    const h = mount(() => useEventAttendance(data, { joinAtOnce: false }))
    expect(await callsOf(() => h.now.join())).toMatchSnapshot()
    expect(statuses()).toEqual(['me:attending'])
    expect(getQueryData('event:e1:payHold:me')).toEqual({ id: 'h1' })
  })

  it('a hold that can not be read does not fail the join', async () => {
    const data = eventData()
    mockQueued.event_attendees = [{ data: row('me') }]
    mockQueued.event_payment_holds = [{ error: DOWN }]
    const h = mount(() => useEventAttendance(data, { joinAtOnce: false }))
    await callsOf(() => h.now.join())
    expect(statuses()).toEqual(['me:attending'])
    expect(getQueryData('event:e1:payHold:me')).toBeUndefined()
  })

  it('the host answers requests, moves the waitlist, flags a no-show and removes people', async () => {
    const data = eventData([row('a', 'requested'), row('b', 'requested'), row('c', 'waitlisted'), row('d'), row('x')], [guest('g1')])
    mockQueued.event_guests = [{ data: [{ id: 'g1' }] }]
    const h = mount(() => useEventAttendance(data))
    const out: Record<string, string[]> = {}
    out.approve = await callsOf(() => h.now.approveRequest('a'))
    out.deny = await callsOf(() => h.now.denyRequest('b', '  full of setters '))
    out.denyNoReason = await callsOf(() => h.now.denyRequest('b', '  '))
    out.offWaitlist = await callsOf(() => h.now.approveFromWaitlist('c'))
    out.noShow = await callsOf(() => h.now.setNoShow('d', true))
    mockQueued.event_attendees = [{ data: [{ user_id: 'x' }] }]
    out.removePlayer = await callsOf(() => h.now.removeParticipant({ kind: 'attendee', userId: 'x', firstName: '', lastName: '', username: '' } as never))
    out.removeGuest = await callsOf(() => h.now.removeParticipant({ kind: 'guest', guestId: 'g1', firstName: '', lastName: '' } as never))
    expect(out).toMatchSnapshot()
    expect(statuses()).toEqual(['a:attending', 'b:denied', 'c:attending', 'd:attending'])
    expect(getQueryData(eventKeys.guests('e1'))).toEqual([])
    expect(toasted()).toEqual([])
  })

  it('every host action that fails says so and leaves the roster as it was', async () => {
    const before = [row('a', 'requested'), row('c', 'waitlisted'), row('d')]
    const data = eventData(before)
    const h = mount(() => useEventAttendance(data))
    mockQueued.event_attendees = [{ error: DOWN }, { error: DOWN }, { error: DOWN }, { error: DOWN }, { data: [] }, { data: [{ user_id: 'd' }] }]
    mockQueued.set_no_show = [{ error: DOWN }]
    mockQueued.event_guests = [{ data: [] }, { data: [{ id: 'g1' }] }]
    await callsOf(() => h.now.approveRequest('a'))
    await callsOf(() => h.now.denyRequest('a', 'no'))
    await callsOf(() => h.now.approveFromWaitlist('c'))
    await callsOf(() => h.now.setNoShow('d', true))
    const player = { kind: 'attendee', userId: 'd', firstName: '', lastName: '', username: '' } as never
    await callsOf(() => h.now.removeParticipant(player))
    await callsOf(() => h.now.removeParticipant(player))
    await callsOf(() => h.now.removeParticipant({ kind: 'guest', guestId: 'g1', firstName: '', lastName: '' } as never))
    expect(show.mock.calls.map(c => c[0])).toMatchSnapshot()
    expect(error.mock.calls).toMatchSnapshot()
    expect(statuses()).toEqual(['a:requested', 'c:waitlisted', 'd:attending'])
  })

  it('a guest goes in while there is room and on the waitlist when it is full; a VTeam player is added by the server', async () => {
    const open = mount(() => useEventAttendance(eventDataOnce(4)))
    mockQueued.event_guests = [{ data: guest('g9') }, { data: guest('g10') }]
    expect(await callsOf(() => open.now.addGuest(' Gus ', ' T '))).toMatchSnapshot()
    expect(getQueryData<unknown[]>(eventKeys.guests('e1'))).toHaveLength(1)
    open.unmount()
    const full = mount(() => useEventAttendance(eventDataOnce(1)))
    expect(await callsOf(() => full.now.addGuest('Gus', 'T'))).toMatchSnapshot()
    mockQueued.add_player_plus_one = [{ data: 'attending' }, { data: 'waitlisted' }, { error: DOWN }]
    expect(await callsOf(() => full.now.addPlayer('p1'))).toMatchSnapshot()
    await callsOf(() => full.now.addPlayer('p2'))
    await callsOf(() => full.now.addPlayer('p3'))
    expect(toasted()).toMatchSnapshot()
  })
})
const dataCache = new Map<number, EventData>()
/** The same data object on every render (a hook reads it as a dependency). */
function eventDataOnce(max: number): EventData {
  if (!dataCache.has(max)) dataCache.set(max, eventData([row('a')], [], max))
  return dataCache.get(max) as EventData
}

describe('co-hosts', () => {
  it('adds and removes, and says when it could not', async () => {
    const data = eventData()
    mockQueued.event_cohosts = [{ data: { user_id: 'p1' } }, {}, { error: DOWN }, { error: DOWN }]
    const h = mount(() => useCohosts(data))
    expect(await callsOf(() => h.now.add({ id: 'p1' } as Profile))).toMatchSnapshot()
    expect(getQueryData(eventKeys.cohosts('e1'))).toEqual([{ user_id: 'co1' }, { user_id: 'p1' }])
    expect(await callsOf(() => h.now.remove('co1'))).toMatchSnapshot()
    expect(getQueryData(eventKeys.cohosts('e1'))).toEqual([{ user_id: 'p1' }])
    await callsOf(() => h.now.add({ id: 'p2' } as Profile))
    await callsOf(() => h.now.remove('p1'))
    expect(toasted()).toEqual(["Couldn't add the co-host", "Couldn't remove the co-host"])
  })
})

describe('teams', () => {
  it('saves each player and each guest, and fails when a save touched nobody', async () => {
    const data = eventData([row('a'), row('b')], [guest('g1')])
    const h = mount(() => useEventTeams(data, true))
    await flush()
    act(() => { h.now.moveToTeam('a', 1); h.now.moveToTeam('g1', 2) })
    act(() => { h.now.togglePin('b') })
    mockQueued.event_attendees = [{ data: [{ user_id: 'a' }] }, { data: [{ user_id: 'b' }] }]
    expect(await callsOf(() => h.now.saveTeams())).toMatchSnapshot()
    expect(getQueryData<{ event_attendees: { team_number: number | null }[] }>(eventKeys.root('e1'))?.event_attendees.map(r => r.team_number)).toEqual([1, null])
    expect(toasted()).toEqual([])
    mockQueued.event_attendees = [{ data: [{ user_id: 'a' }] }, { data: [] }]
    expect((await callsOf(() => h.now.saveTeams())).filter(c => c.startsWith('event_guests'))).toEqual([])
    mockQueued.event_attendees = [{ error: DOWN }]
    await callsOf(() => h.now.saveTeams())
    expect(error.mock.calls.map(c => [c[0], c[1].message])).toEqual([
      ["Couldn't save teams", 'Saving teams changed no row'], ["Couldn't save teams", 'down'],
    ])
  })
})

describe('court queue', () => {
  const state = { courts: [[1, 2]], queue: [3], games: [] }
  const saved = (version: number, over = {}) => ({ event_id: 'e1', rule: 'stay', stay_max: 2, state, version, ended_at: null, updated_at: 'u', ...over })

  it('reads the row, saves from the version it has, and shows the newer one from another phone', async () => {
    mockQueued.event_court_queues = [{ data: saved(3) }]
    const h = mount(() => useCourtQueue('e1'))
    await flush()
    expect(mockCalls).toMatchSnapshot()
    expect(h.now.queue).toMatchSnapshot()
    const q = h.now.queue as CourtQueue
    mockQueued.save_court_queue = [{ data: saved(4) }]
    expect(await callsOf(() => h.now.apply(q.state, q.rule, { event: 'result' }))).toMatchSnapshot()
    expect(h.now.queue?.version).toBe(4)
    act(() => mockBindings[0].handler({ new: saved(2) }))
    expect(h.now.queue?.version).toBe(4)
    act(() => mockBindings[0].handler({ new: saved(6, { ended_at: 'x' }) }))
    expect([h.now.queue?.version, h.now.queue?.ended]).toEqual([6, true])
    act(() => mockBindings[0].handler({ eventType: 'DELETE' }))
    expect(h.now.queue).toBeNull()
  })

  // Pinned as it is today, not as meant: the client's error is a plain object, `useMutation` wraps it
  // without its code, so the PT409 branch ("Someone else updated the courts") never shows.
  it('a save another phone beat shows theirs; every failure says the same and reads again', async () => {
    mockQueued.event_court_queues = [{ data: saved(3) }, { data: saved(5) }, { data: saved(5) }]
    const h = mount(() => useCourtQueue('e1'))
    await flush()
    const q = h.now.queue as CourtQueue
    mockQueued.save_court_queue = [{ error: { message: 'stale', code: 'PT409' } }, { error: DOWN }]
    await callsOf(() => h.now.apply(q.state, q.rule))
    expect(h.now.queue?.version).toBe(5)
    await callsOf(() => h.now.apply(q.state, { kind: 'both_off' } as never, { ended: true }))
    expect(mockCalls).toMatchSnapshot()
    expect(toasted()).toMatchSnapshot()
  })

  it('a row it can not read is no queue', async () => {
    mockQueued.event_court_queues = [{ data: saved(3, { state: { nope: 1 } }) }]
    const h = mount(() => useCourtQueue('e1'))
    await flush()
    expect(h.now.queue).toBeNull()
  })
})

describe('cheers', () => {
  it('reads what the viewer gave, sends, takes one back and takes all back', async () => {
    const given = { id: 'k1', event_id: 'e1', giver_id: 'me', receiver_id: 'a', cheer_type: 'mvp' }
    mockQueued.cheers = [{ data: [given] }]
    const h = mount(() => useEventCheers('e1', 'me', true))
    await flush()
    const out: Record<string, unknown> = { read: mockCalls }
    act(() => h.now.toggleCheer('b', 'mvp' as never))
    mockQueued.cheers = [{ data: [{ ...given, id: 'k2', receiver_id: 'b' }] }]
    out.send = await callsOf(() => h.now.submitCheers())
    expect(h.now.myCheersGiven.map(c => c.id)).toEqual(['k1', 'k2'])
    out.takeBack = await callsOf(() => h.now.toggleCheer('a', 'mvp' as never))
    out.reset = await callsOf(() => h.now.resetCheers())
    expect(out).toMatchSnapshot()
    expect(h.now.myCheersGiven).toEqual([])
  })

  it('a failed send is shown in place; a failed take-back comes back', async () => {
    const given = { id: 'k1', event_id: 'e1', giver_id: 'me', receiver_id: 'a', cheer_type: 'mvp' }
    mockQueued.cheers = [{ data: [given] }, { error: DOWN }, { error: DOWN }, { error: DOWN }]
    const h = mount(() => useEventCheers('e1', 'me', true))
    await flush()
    act(() => h.now.toggleCheer('b', 'mvp' as never))
    await callsOf(() => h.now.submitCheers())
    expect(h.now.cheerSubmitError).toBe('down')
    await callsOf(() => h.now.toggleCheer('a', 'mvp' as never))
    await callsOf(() => h.now.resetCheers())
    expect(h.now.myCheersGiven).toEqual([given])
    expect(toasted()).toEqual(["Couldn't save your cheers", "Couldn't save your cheers"])
  })
})

describe('discussion', () => {
  it('posts, replies, edits and deletes', async () => {
    const data = eventData()
    const h = mount(() => useEventComments(data, { isHostOrCohost: true }))
    const out: Record<string, string[]> = {}
    mockQueued.event_comments = [{ data: { id: 'c1' } }, { data: { id: 'c2' } }, { data: { id: 'c1', body: 'x' } }, { data: { id: 'c1', deleted_at: 'd' } }]
    out.post = await callsOf(() => h.now.post('hi @ana', true, ['ana']))
    act(() => h.now.setReplyTo({ id: 'c1' } as never))
    out.reply = await callsOf(() => h.now.post('yes', false, []))
    act(() => h.now.setEditing({ id: 'c1' } as never))
    out.edit = await callsOf(() => h.now.post('x', false, []))
    out.remove = await callsOf(() => h.now.remove('c1'))
    expect(out).toMatchSnapshot()
    expect(getQueryData<{ rows: unknown[] }>(eventKeys.comments('e1'))?.rows).toEqual([{ id: 'c1', deleted_at: 'd' }, { id: 'c2' }])
  })

  it('each failure has its own words', async () => {
    const data = eventData()
    const h = mount(() => useEventComments(data, { isHostOrCohost: false }))
    mockQueued.event_comments = [{ error: DOWN }, { error: DOWN }, { error: DOWN }]
    await callsOf(() => h.now.post('hi', true, []).catch(() => {}))
    act(() => h.now.setEditing({ id: 'c1' } as never))
    await callsOf(() => h.now.post('hi', false, []).catch(() => {}))
    await callsOf(() => h.now.remove('c1'))
    expect(toasted()).toEqual(["Couldn't post your comment", "Couldn't edit the comment", "Couldn't delete the comment"])
  })
})

describe('"I\'ve paid"', () => {
  it('reads the flags, sets and unsets the viewer\'s, and rolls back', async () => {
    mockQueued.event_payments = [{ data: [{ user_id: 'a', refunded_at: null }, { user_id: 'b', refunded_at: 'r' }] }]
    const h = mount(() => useEventPayments('e1', 'me', { enabled: true, onRoster: true }))
    await flush()
    const out: Record<string, string[]> = { read: mockCalls }
    expect([[...h.now.paidUserIds], [...h.now.refundedUserIds]]).toEqual([['a'], ['b']])
    out.paid = await callsOf(() => h.now.setPaid(true))
    expect(h.now.iPaid).toBe(true)
    out.unpaid = await callsOf(() => h.now.setPaid(false))
    expect(h.now.iPaid).toBe(false)
    expect(out).toMatchSnapshot()
    mockQueued.event_payments = [{ error: DOWN }]
    await callsOf(() => h.now.setPaid(true))
    expect(h.now.iPaid).toBe(false)
    expect(toasted()).toEqual(["Couldn't save"])
  })
})

describe('what to bring', () => {
  const net = { id: 'i1', label: 'Net', required: true, quantity: 2, covered: 0, claimers: null } as unknown as BringItem
  it('reads, claims and gives back', async () => {
    mockQueued.get_event_bring_list = [{ data: [net] }]
    const h = mount(() => useEventBringList('e1', 'me'))
    await flush()
    const out: Record<string, string[]> = { read: mockCalls }
    expect(h.now.items.map(i => i.claimers)).toEqual([[]])
    const item = h.now.items[0]
    out.claim = await callsOf(() => h.now.claim(item, 2))
    out.release = await callsOf(() => h.now.release(item))
    expect(out).toMatchSnapshot()
    mockQueued.claim_bring_item = [{ error: DOWN }]
    mockQueued.release_bring_item = [{ error: DOWN }]
    await callsOf(() => h.now.claim(item))
    await callsOf(() => h.now.release(item))
    expect(toasted()).toMatchSnapshot()
  })
})

describe('small reads', () => {
  it('why the host said no, only once they did', async () => {
    mount(() => useMyDenialReason('e1', 'me', false))
    await flush()
    expect(mockCalls).toEqual([])
    mockQueued.event_attendee_denials = [{ data: { reason: 'full' } }]
    const h = mount(() => useMyDenialReason('e1', 'me', true))
    await flush()
    expect(h.now).toBe('full')
    expect(mockCalls).toMatchSnapshot()
  })

  it('whose Team pass the viewer is on', async () => {
    mockQueued.event_attendees = [{ data: { pass_hold_id: 'h1', added_by: 'bo' } }, { data: { pass_hold_id: null, added_by: 'bo' } }]
    const on = mount(() => useMyTeamSpot('e1', 'me', true))
    const off = mount(() => useMyTeamSpot('e2', 'me', true))
    await flush()
    expect([on.now, off.now]).toEqual(['bo', null])
    expect(mockCalls).toMatchSnapshot()
  })

  it('calling off a game: the server cancels or deletes, and says why not', async () => {
    const h = mount(() => useDeleteEvent('e1', 'me'))
    mockQueued.cancel_event = [
      { data: 'deleted' }, { data: 'cancelled' }, { error: DOWN },
      { error: { message: 'x', code: '22023' } }, { error: { message: 'x', code: '42501' } },
    ]
    const calls = await callsOf(() => h.now.mutate(undefined))
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatch(/cancel_event.*"p_event_id": ?"e1"/)
    expect([...show.mock.calls, ...error.mock.calls]).toEqual([])
    const said: (string | undefined)[] = []
    for (let i = 0; i < 4; i++) {
      await callsOf(() => h.now.mutate(undefined))
      said.push(show.mock.calls.at(-1)?.[0].message ?? (error.mock.calls.length ? 'the generic message' : undefined))
      show.mockClear(); error.mockClear()
    }
    expect(said).toEqual([
      'Game cancelled. Players have been told.',
      'the generic message',
      "It has started, so it stays in its players' history.",
      'Only the host can cancel it.',
    ])
  })

  it('removing someone who is already gone takes their card away; one still there is an error', async () => {
    const data = eventData([row('d'), row('x')], [guest('g1'), guest('g2')])
    const h = mount(() => useEventAttendance(data))
    const player = (userId: string) => ({ kind: 'attendee', userId, firstName: '', lastName: '', username: '' }) as never
    const plusOne = (guestId: string) => ({ kind: 'guest', guestId, firstName: '', lastName: '' }) as never
    let gone: boolean | undefined
    // Nothing deleted, and a fresh look finds nobody.
    mockQueued.event_attendees = [{ data: [] }, { data: [] }]
    await callsOf(async () => { gone = await h.now.removeParticipant(player('d')) })
    expect([gone, statuses()]).toEqual([true, ['x:attending']])
    mockQueued.event_guests = [{ data: [] }, { data: [] }]
    await callsOf(async () => { gone = await h.now.removeParticipant(plusOne('g1')) })
    expect(gone).toBe(true)
    expect((getQueryData(eventKeys.guests('e1')) as { id: string }[]).map(g => g.id)).toEqual(['g2'])
    expect(error).not.toHaveBeenCalled()
    // Nothing deleted, and they're still there.
    mockQueued.event_attendees = [{ data: [] }, { data: [{ user_id: 'x' }] }]
    await callsOf(async () => { gone = await h.now.removeParticipant(player('x')) })
    expect([gone, statuses()]).toEqual([false, ['x:attending']])
    expect(error.mock.calls.map(c => c[0])).toEqual(["Couldn't remove them"])
  })

  it('the recap: points, cheers and games this year, or an error from any of them', async () => {
    mockQueued.point_events = [{ data: [{ amount: 2 }, { amount: 3 }] }, { data: [] }]
    mockQueued.cheers = [{ count: 4 }, { count: 0 }]
    mockQueued.event_attendees = [{ count: 9 }, { error: DOWN }]
    const ok = mount(() => useMyGameRecap('e1', 'me', '2026-12-10T18:00:00Z', true))
    await flush()
    expect(ok.now.data).toEqual({ pointsPaid: 5, cheers: 4, gamesThisYear: 9 })
    // The year's start follows the device's zone, and CI runs this in four.
    expect(mockCalls.map(c => c.replace(/(\.gte\("events\.event_date", )"[^"]+"/, '$1<start of the year>'))).toMatchSnapshot()
    const bad = mount(() => useMyGameRecap('e2', 'me', '2026-12-10T18:00:00Z', true))
    await flush()
    expect([bad.now.data, (bad.now.error as Error | null)?.message]).toEqual([undefined, 'down'])
  })

  it('the host\'s next game, with its faces', async () => {
    mockQueued.events = [{ data: [{ id: 'n1' }] }, { data: [] }]
    const h = mount(() => useHostNextGame('host', true))
    await flush()
    expect(mockCalls).toMatchSnapshot()
    expect(h.now.data?.id).toBe('n1')
    const none = mount(() => useHostNextGame('host2', true))
    await flush()
    expect(none.now.data).toBeNull()
  })
})

describe('pay to join', () => {
  const LINK = { event_id: 'e1', product_url: 'https://shop.example/p', price_cents: 1200 }
  const TEAM = { event_id: 'e1', product_url: 'https://shop.example/team', price_cents: 6000, spots: 6 }
  const hold = (over = {}) => ({
    id: 'h1', event_id: 'e1', user_id: 'me', held_at: '2026-12-19T17:50:00Z', expires_at: '2026-12-19T18:05:00Z',
    paid_at: null, released_at: null, left_at: null, spots: 1, ...over,
  })
  async function open(over: Record<string, Result[]> = {}, h = hold()) {
    mockAlways = { event_payment_links: { data: LINK }, event_team_passes: { data: TEAM }, event_payment_holds: { data: h } }
    mockQueued = over
    const m = mount<PayToJoinApi>(() => usePayToJoin({ eventId: 'e1', isAttending: true, title: 'Friday' }))
    await flush()
    await flush()
    return m
  }
  const unique = (calls: string[]) => [...new Set(calls)].sort()

  it('a game with no product reads only the product', async () => {
    const h = mount(() => usePaymentLinked('e1'))
    const p = mount(() => usePayToJoin({ eventId: 'e1', isAttending: false, title: 'Friday' }))
    await flush()
    expect(h.now).toBe(false)
    expect([p.now.state, p.now.priceCents, p.now.msLeft()]).toEqual(['none', null, 0])
    expect(mockCalls).toMatchSnapshot()
    p.unmount()
  })

  it('a held spot: the reads, the price and the time left', async () => {
    const h = await open({ my_credit_for_event: [{ data: 2 }], my_credit_expiry_for_event: [{ data: [{ expires_at: 'x', credits: 1 }] }] })
    expect(unique(mockCalls)).toMatchSnapshot()
    expect([h.now.state, h.now.phase, h.now.priceCents, h.now.isTeam, h.now.msLeft(), h.now.creditSpots, h.now.creditSoonest])
      .toEqual(['held', 'held', 1200, false, 300_000, 2, { expires_at: 'x', credits: 1 }])
    h.unmount()
  })

  it('a team: its price, and players before names', async () => {
    const h = await open({
      event_guests: [{ data: [{ id: 'g1', first_name: 'Open spot' }] }],
      event_attendees: [{ data: [{ user_id: 'p1', profiles: person('p1') }, { user_id: 'p2', profiles: null }] }],
    }, hold({ spots: 6 }))
    expect(unique(mockCalls).filter(c => c.includes('pass_hold_id'))).toMatchSnapshot()
    expect([h.now.isTeam, h.now.priceCents]).toEqual([true, 6000])
    expect(h.now.teamSpots.map(s => [s.id, s.first_name, s.kind])).toEqual([['p1', 'p1', 'player'], ['p2', 'Player', 'player'], ['g1', 'Open spot', 'name']])
    h.unmount()
  })

  it('a team whose spots can not be read shows none', async () => {
    const h = await open({ event_attendees: [{ error: DOWN }] }, hold({ spots: 6 }))
    expect(h.now.teamSpots).toEqual([])
    h.unmount()
  })

  it('paying opens the product and asks the store; a store that can not be asked changes nothing', async () => {
    const { openCheckout } = jest.requireMock('../lib/openCheckout') as { openCheckout: jest.Mock }
    const h = await open()
    const calls = await callsOf(() => h.now.pay())
    expect(openCheckout).toHaveBeenCalledWith('https://shop.example/p')
    expect(calls[0]).toBe('fn:squarespace-sync({"body":{"eventId":"e1"}})')
    expect([h.now.phase, h.now.checking]).toEqual(['pending', false])
    h.unmount()
  })

  it('every change it sends, and the words when one fails', async () => {
    const h = await open({}, hold({ spots: 6 }))
    const actions: Record<string, () => Promise<boolean>> = {
      altEmail: () => h.now.setAltEmail(' other@example.com '),
      withCredit: () => h.now.joinWithCredit(),
      leaveCredit: () => h.now.leavePaid('credit', 'Bryan'),
      leaveRefund: () => h.now.leavePaid('refund', 'Bryan'),
      joinTeam: () => h.now.joinTeam(['Ana', ' ']),
      rename: () => h.now.renameSpot('g1', 'Ana'),
      setPlayer: () => h.now.setSpotPlayer('g1', 'p1'),
      removePlayer: () => h.now.removeSpotPlayer('p1'),
      creditSpot: () => h.now.creditSpot('g1'),
    }
    const rpcs = ['set_payment_alt_email', 'join_with_credit', 'leave_paid_game', 'join_with_team_pass', 'set_team_spot_name', 'set_team_spot_player', 'remove_added_player', 'credit_team_spot']
    mockQueued.join_with_credit = [{ data: 'attending' }]
    mockQueued.leave_paid_game = [{ data: 3 }, { data: 0 }]
    const sent: Record<string, unknown> = {}
    for (const [name, run] of Object.entries(actions)) {
      let ok: boolean | undefined
      const calls = await callsOf(() => run().then(v => { ok = v }))
      sent[name] = { calls: calls.filter(c => /^(rpc|fn):/.test(c) && !c.includes('my_credit')), ok }
    }
    expect(sent).toMatchSnapshot()
    expect(toasted()).toMatchSnapshot()
    show.mockClear()
    error.mockClear()
    for (const r of rpcs) mockQueued[r] = [{ error: DOWN }, { error: DOWN }]
    const oks: (boolean | undefined)[] = []
    for (const run of Object.values(actions)) await callsOf(() => run().then(v => { oks.push(v) }))
    expect(oks).toEqual(Object.values(actions).map(() => false))
    expect(toasted()).toMatchSnapshot()
    h.unmount()
  })
})
