import React from 'react'
import { act, render } from '@testing-library/react-native'
import { __resetQueryCache } from '../lib/query'
import { reportRequest } from '../lib/serverHealth'
import { keepMyGames } from '../hooks/event/offline/keepMyGames'
import { offlineGame, saveOfflineGames } from '../lib/offlineGames'
import { useEventData } from '../hooks/event/useEventData'
import type { EventData, EventWithDetails } from '../types'

// #556: the game page's data with no signal, and what happens when it comes back.
let mockOffline = false
let mockRow: unknown = null
let mockReads = 0
let mockMany = false
jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const answer = async () => {
        if (table === 'events') mockReads++
        if (mockOffline) return { data: null, error: { message: 'Failed to fetch' } }
        return { data: table === 'events' ? (mockMany ? [mockRow] : mockRow) : table === 'profiles' ? null : [], error: null }
      }
      const b: Record<string, unknown> = {}
      for (const op of ['select', 'eq', 'order', 'limit', 'lt', 'in', 'maybeSingle']) b[op] = () => b
      b.then = (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => answer().then(ok, no)
      return b
    },
  },
}))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'me', loading: false, isGuest: false, session: null }) }))
jest.mock('expo-router', () => ({ useFocusEffect: () => {} }))
const mockMemory = new Map<string, string>()
jest.mock('../lib/deviceStore', () => ({
  deviceStore: () => ({ getItem: (k: string) => mockMemory.get(k) ?? null, setItem: (k: string, v: string) => { mockMemory.set(k, v) }, removeItem: (k: string) => { mockMemory.delete(k) } }),
}))

const HOUR = 3_600_000
const row = (title: string, status = 'attending') => ({
  id: 'e1', created_by: 'host', title, event_date: new Date(Date.now() + 5 * HOUR).toISOString(), duration_minutes: 120, max_attendees: 12,
  profiles: null, event_tags: [], event_attendees: [{ event_id: 'e1', user_id: 'me', status, joined_at: 'x', profiles: null }],
}) as unknown as EventWithDetails

let data!: EventData
function Page() { data = useEventData('e1'); return null }
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await new Promise(r => setTimeout(r, 0)) })

beforeEach(() => {
  __resetQueryCache()
  reportRequest('ok') // not __resetServerHealth: that also drops lib/query's recovery listener
  mockMemory.clear()
  mockOffline = false
  mockReads = 0
  mockMany = false
  mockRow = row('From the server')
})

describe('a game page with no signal', () => {
  it('opens on the saved copy, dated when it was read, and takes no actions on it', async () => {
    const savedAt = Date.now() - 2 * HOUR
    saveOfflineGames('me', [{ savedAt, event: row('Saved'), guests: [], cohosts: [] }])
    mockOffline = true
    render(<Page />)
    expect(data.event?.title).toBe('Saved')
    await settle()
    expect(data).toMatchObject({ isLoading: false, loadError: null, seedOnly: true, readAt: savedAt, commentsFailed: true })
    // The failed read never counts as a new copy.
    expect(offlineGame('me', 'e1')?.savedAt).toBe(savedAt)
  })

  it('with a connection the saved copy shows first and the server replaces it, for good', async () => {
    saveOfflineGames('me', [{ savedAt: Date.now() - 2 * HOUR, event: row('Saved'), guests: [], cohosts: [] }])
    const view = render(<Page />)
    expect(data).toMatchObject({ seedOnly: true })
    await settle()
    expect(data.event?.title).toBe('From the server')
    expect(data.seedOnly).toBe(false)
    expect(offlineGame('me', 'e1')?.event.title).toBe('From the server')
    // Join and Leave stay: `seedOnly` used to come back once the answer was 30 s old.
    const later = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000)
    view.rerender(<Page />)
    expect(data.seedOnly).toBe(false)
    later.mockRestore()
  })

  it('opening one of your games keeps it; leaving it, or its deletion, drops it', async () => {
    const view = render(<Page />)
    await settle()
    expect(offlineGame('me', 'e1')).not.toBeNull()
    mockRow = row('From the server', 'denied')
    await act(async () => { await data.refresh() })
    expect(offlineGame('me', 'e1')).toBeNull()
    mockRow = row('Back in')
    await act(async () => { await data.refresh() })
    expect(offlineGame('me', 'e1')).not.toBeNull()
    mockRow = null
    await act(async () => { await data.refresh() })
    expect(offlineGame('me', 'e1')).toBeNull()
    view.unmount()
  })

  it('when the connection is back, what is on screen refetches although it never failed', async () => {
    render(<Page />)
    await settle()
    act(() => { reportRequest('network'); reportRequest('network') })
    const before = mockReads
    const later = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + HOUR)
    await act(async () => { reportRequest('ok') })
    later.mockRestore()
    await settle()
    expect(mockReads).toBeGreaterThan(before)
  })
})

describe('keeping games that were never opened', () => {
  beforeEach(() => { mockMany = true })

  it('reads the missing ones once, then not again within the hour', async () => {
    await keepMyGames('me', ['e1'])
    expect(offlineGame('me', 'e1')?.event.title).toBe('From the server')
    await keepMyGames('me', ['e1'])
    expect(mockReads).toBe(1)
    await keepMyGames('me', ['e1'], Date.now() + HOUR)
    expect(mockReads).toBe(2)
  })

  it('a kept game the feed no longer lists is dropped once the server says you are out', async () => {
    await keepMyGames('me', ['e1'])
    mockRow = row('Left it', 'denied')
    await keepMyGames('me', [])
    expect(offlineGame('me', 'e1')).toBeNull()
  })

  it('a failed read keeps the copy it had', async () => {
    await keepMyGames('me', ['e1'])
    mockOffline = true
    await expect(keepMyGames('me', [])).rejects.toBeTruthy()
    expect(offlineGame('me', 'e1')).not.toBeNull()
  })
})
