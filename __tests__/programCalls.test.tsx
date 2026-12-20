import React from 'react'
import { AppState } from 'react-native'
import { act, render } from '@testing-library/react-native'
import { __resetQueryCache } from '../lib/query'
import { track } from '../lib/analytics'
import { toast } from '../lib/toast'
import { useAlsoOn } from '../hooks/useAlsoOn'
import { useExternalProgram, useExternalPrograms } from '../hooks/useExternalPrograms'
import { useFreeAgentActions, useFreeAgentCounts, useFreeAgents } from '../hooks/useFreeAgents'
import { useOutsideSession } from '../hooks/useOutsideSession'
import { useSheetScores } from '../hooks/useSheetScores'
import type { ExternalSession, FreeAgentDraft } from '../types'

/**
 * Characterization tests for everything the app reads and writes about volleyball outside vteam
 * (refactor 10/12, ideas/refactor-plan.md): Skelly's programs and sessions, Find a team, live
 * scores. The exact chain each call sends, what comes back, and what an `{ error }` does, pinned
 * through the hooks before the calls move into api modules. The move must keep every assertion
 * and snapshot unchanged.
 */

jest.mock('expo-router', () => ({ useFocusEffect: () => {} }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../lib/sentry', () => ({ Sentry: { addBreadcrumb: jest.fn(), captureException: jest.fn() } }))
jest.mock('../hooks/useFeedCity', () => ({ useFeedRegion: () => 'austin' }))
let mockUser: string | null = 'me'
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: mockUser, isGuest: !mockUser, loading: false }) }))

type Result = { data?: unknown; error?: { message: string; code?: string } | null }
let mockCalls: string[]
let mockAnswers: Record<string, Result>
const mockTake = (name: string): Result => mockAnswers[name] ?? { data: null, error: null }
/** One chained query is one line: `program_free_agents.delete().eq("id", "f1")`. */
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
      mockCalls.push(`rpc:${name}(${JSON.stringify(args)})`)
      return Promise.resolve(mockTake(name))
    },
  },
}))

const NOW = new Date('2026-12-20T18:00:00Z')
const DOWN = { message: 'down', code: 'XX000' }
const flush = () => act(async () => { for (let i = 0; i < 40; i++) await Promise.resolve() })

/** Mounts a hook, lets it settle, and returns its latest value on each read. */
async function mount<T>(hook: () => T): Promise<{ readonly now: T; unmount: () => void }> {
  let value: T
  function Probe() { value = hook(); return null }
  const r = render(<Probe />)
  await flush()
  return { get now() { return value }, unmount: () => r.unmount() }
}

const program = (id: string, over = {}) => ({
  id, region: 'austin', kind: 'league', title: id, starts_on: '2027-01-10', ends_on: '2027-03-10', signup_by: null, ...over,
})
const session = (id: string, over: Partial<ExternalSession> = {}): ExternalSession => ({
  id, source_id: 'riverbend', title: 'Riverbend Open Gym', venue: 'Riverbend Rec Center', city: 'Austin', surface: 'indoor',
  session_type: 'Open play', level: null, price: '$8', starts_at: '2026-12-22T00:30:00.000Z', ends_at: null,
  signup_url: 'https://example.com/riverbend', signup_label: null, note: null, verified_at: null, region: 'austin', ...over,
})

let show: jest.SpyInstance
let error: jest.SpyInstance
beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['queueMicrotask', 'nextTick'] })
  __resetQueryCache()
  mockCalls = []
  mockAnswers = {}
  mockUser = 'me'
  jest.clearAllMocks()
  show = jest.spyOn(toast, 'show').mockImplementation(() => 0)
  error = jest.spyOn(toast, 'error').mockImplementation(() => 0)
})
afterEach(() => { jest.useRealTimers() })

describe('leagues and tournaments run elsewhere', () => {
  it('one read for every region, shared by the lists and a single program', async () => {
    mockAnswers.external_programs = { data: [program('p1'), program('p2', { region: 'dallas' })] }
    const list = await mount(() => useExternalPrograms())
    const one = await mount(() => useExternalProgram('p2'))
    expect(mockCalls).toMatchSnapshot()
    expect(list.now.data).not.toBeNull()
    expect(one.now.program?.id).toBe('p2')
    expect((await mount(() => useExternalProgram('nope'))).now.program).toBeNull()
    expect(mockCalls).toHaveLength(1)
  })
  it('nothing back is an empty list; a failed read is an error with no list', async () => {
    const empty = await mount(() => useExternalPrograms())
    expect([empty.now.data === null, empty.now.error ?? null]).toEqual([false, null])
    empty.unmount()
    __resetQueryCache()
    mockAnswers.external_programs = { error: DOWN }
    const failed = await mount(() => useExternalPrograms())
    expect(failed.now.data).toBeNull()
    expect((failed.now.error as Error).message).toBe('down')
  })
})

describe('an outside session by its link', () => {
  it('comes from the loaded feed without a request, and no link is no session', async () => {
    const s = session('s1')
    expect((await mount(() => useOutsideSession('s1', [s]))).now).toEqual({ session: s, loading: false, missing: false })
    expect((await mount(() => useOutsideSession('', [s]))).now).toEqual({ session: null, loading: false, missing: false })
    expect(mockCalls).toEqual([])
  })
  it('else is read by id', async () => {
    mockAnswers.external_sessions = { data: session('s2') }
    const h = await mount(() => useOutsideSession('s2', []))
    expect(mockCalls).toMatchSnapshot()
    expect(h.now).toEqual({ session: session('s2'), loading: false, missing: false })
  })
  it.each([
    ['nothing found', { data: null }],
    ['another id', { data: session('other') }],
    ['already over', { data: session('s3', { starts_at: '2026-12-20T15:00:00Z', ends_at: '2026-12-20T17:59:00Z' }) }],
    ['started, with no end time', { data: session('s3', { starts_at: '2026-12-20T17:59:00Z' }) }],
    ['a failed read', { error: DOWN }],
  ])('%s is missing', async (_what, answer) => {
    mockAnswers.external_sessions = answer as Result
    expect((await mount(() => useOutsideSession('s3', []))).now).toEqual({ session: null, loading: false, missing: true })
  })
  it('one still being played is shown', async () => {
    const on = session('s4', { starts_at: '2026-12-20T17:00:00Z', ends_at: '2026-12-20T18:01:00Z' })
    mockAnswers.external_sessions = { data: on }
    expect((await mount(() => useOutsideSession('s4', []))).now.session).toEqual(on)
  })
  it('"Also on" reads the source\'s later sessions; a failed read leaves the feed\'s own', async () => {
    const open = session('s5')
    mockAnswers.external_sessions = { data: [session('later', { starts_at: '2026-12-29T00:30:00.000Z' })] }
    const h = await mount(() => useAlsoOn(open, []))
    expect(mockCalls).toMatchSnapshot()
    expect(h.now.map(s => s.id)).toEqual(['later'])
    h.unmount()
    __resetQueryCache()
    mockAnswers.external_sessions = { error: DOWN }
    expect((await mount(() => useAlsoOn(open, []))).now).toEqual([])
  })
})

describe('Find a team', () => {
  const draft: FreeAgentDraft = { want: 'team', positions: ['setter', 'setter'], note: '  hi  ' } as unknown as FreeAgentDraft

  it('counts each program once, whatever the order, and asks nothing for no programs', async () => {
    mockAnswers.program_free_agent_counts = { data: [{ program_id: 'a', n: 3 }] }
    const h = await mount(() => useFreeAgentCounts(['b', 'a', 'b']))
    await mount(() => useFreeAgentCounts(['a', 'b']))
    expect(mockCalls).toEqual(['rpc:program_free_agent_counts({"p_ids":["a","b"]})'])
    expect([...(h.now ?? [])]).toEqual([['a', 3]])
    expect((await mount(() => useFreeAgentCounts([]))).now).toBeNull()
    expect(mockCalls).toHaveLength(1)
  })
  it('a failed count is no count', async () => {
    mockAnswers.program_free_agent_counts = { error: DOWN }
    expect((await mount(() => useFreeAgentCounts(['a']))).now).toBeNull()
  })
  it('lists who is looking to signed-in players only', async () => {
    const h = await mount(() => useFreeAgents('p1'))
    expect(mockCalls).toMatchSnapshot()
    expect(h.now.data).toEqual([])
    mockCalls = []
    mockUser = null
    await mount(() => useFreeAgents('p1'))
    expect(mockCalls).toEqual([])
  })
  it('a failed list is an error', async () => {
    mockAnswers.program_free_agents = { error: DOWN }
    const h = await mount(() => useFreeAgents('p1'))
    expect((h.now.error as Error).message).toBe('down')
  })
  it('adds, changes and removes the viewer\'s entry, and says so', async () => {
    const h = await mount(() => useFreeAgentActions('p1'))
    const act1 = async (fn: () => Promise<unknown>) => { await act(async () => { await fn().catch(() => {}) }); await flush() }
    await act1(() => h.now.save.mutate({ draft, id: null }))
    expect(track).toHaveBeenCalledTimes(1)
    await act1(() => h.now.save.mutate({ draft, id: 'f1' }))
    expect(track).toHaveBeenCalledTimes(1)
    await act1(() => h.now.remove.mutate('f1'))
    expect(mockCalls).toMatchSnapshot()
    expect(show.mock.calls.map(c => [c[0].message, c[0].variant])).toEqual([["You're on the list", 'success'], ['Saved', 'success'], ["You're off the list", 'info']])
    expect(error).not.toHaveBeenCalled()
  })
  it('says when it could not, and a guest sends nothing', async () => {
    mockAnswers.program_free_agents = { error: DOWN }
    const h = await mount(() => useFreeAgentActions('p1'))
    const act1 = async (fn: () => Promise<unknown>) => { await act(async () => { await fn().catch(() => {}) }); await flush() }
    await act1(() => h.now.save.mutate({ draft, id: null }))
    await act1(() => h.now.remove.mutate('f1'))
    expect(error.mock.calls.map(c => [c[0], (c[1] as Error).message])).toEqual([["Couldn't save", 'down'], ["Couldn't remove you", 'down']])
    expect([show.mock.calls.length, (track as jest.Mock).mock.calls.length]).toEqual([0, 0])
    mockCalls = []
    mockUser = null
    const guest = await mount(() => useFreeAgentActions('p1'))
    await act1(() => guest.now.save.mutate({ draft, id: null }))
    expect(mockCalls).toEqual([])
  })
})

describe('live scores from a Google Sheet', () => {
  const ID = Object.keys(jest.requireActual('../constants/liveScores').LIVE_SCORE_SHEETS)[0]
  const answer = (over = {}) => ({ ok: true, status: 200, json: async () => ({ settings: { refresh_seconds: 10 }, matches: [], standings: {} }), ...over })
  const realFetch = global.fetch
  afterEach(() => { global.fetch = realFetch })

  it('reads the sheet, then again every 30 s while the screen is open', async () => {
    const fetchMock = jest.fn(async () => answer())
    global.fetch = fetchMock as never
    const inFront = (state: string) => Object.defineProperty(AppState, 'currentState', { value: state, configurable: true, writable: true })
    inFront('active')
    const h = await mount(() => useSheetScores(ID))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]).toEqual([h.now.url, { headers: { accept: 'application/json' } }])
    await act(async () => { jest.advanceTimersByTime(29_000) }); await flush()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await act(async () => { jest.advanceTimersByTime(1_500) }); await flush()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    inFront('background')
    await act(async () => { jest.advanceTimersByTime(60_000) }); await flush()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    inFront('active')
    h.unmount()
    jest.advanceTimersByTime(120_000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('a refusal names the status, and a tournament with no sheet asks nothing', async () => {
    const fetchMock = jest.fn(async () => answer({ ok: false, status: 503 }))
    global.fetch = fetchMock as never
    const h = await mount(() => useSheetScores(ID))
    expect((h.now.error as Error).message).toBe('Scores feed answered 503')
    h.unmount()
    fetchMock.mockClear()
    const none = await mount(() => useSheetScores(null))
    expect([none.now.url, fetchMock.mock.calls.length]).toEqual([null, 0])
  })
})
