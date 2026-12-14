import React, { useEffect } from 'react'
import { act, render } from '@testing-library/react-native'
import { __resetQueryCache } from '../lib/query'
import { addClubPostComment, createClubPost, setClubPostLike } from '../hooks/club/clubPostWrites'
import { writeMembership, useClubGameAlerts } from '../hooks/club/useClubMembership'
import { useClubEdit } from '../hooks/club/useClubEdit'
import { uploadClubPhoto } from '../hooks/club/useClubMedia'
import { useClubStyle } from '../hooks/club/useClubStyle'
import { useDeleteClub } from '../hooks/club/useDeleteClub'
import { useClubPollActions } from '../hooks/useClubPollActions'
import { useMyClubsBrief } from '../hooks/useMyClubsBrief'
import { CLUB_STYLE_COPY } from '../constants/clubStyleCopy'
import type { ClubWithDetails } from '../types'

/**
 * Characterization tests for every club Supabase call (refactor 4/12, ideas/refactor-plan.md):
 * the exact chain each one sends and what happens on a `{ error }`, pinned before the calls move
 * into hooks/club/api.ts. The move must keep every assertion here unchanged.
 */

jest.mock('expo-router', () => ({ useFocusEffect: () => {} }))
jest.mock('../lib/sentry', () => ({ Sentry: { captureException: jest.fn() } }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../lib/toast', () => ({ toast: { error: jest.fn(), show: jest.fn() } }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'u1', isGuest: false, loading: false }) }))
jest.mock('../lib/storedFile', () => ({
  replaceStoredFile: async ({ save }: { save: (p: string) => Promise<void> }) => { await save('club-1/avatar-1.jpg') },
}))

type Result = { data?: unknown; error?: { message: string } | null }
let mockCalls: string[]
let mockResult: Result

function mockChain(head: string): unknown {
  const proxy: unknown = new Proxy({}, {
    get(_t, prop: string) {
      if (prop === 'then') {
        return (resolve: (v: Result) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve(mockResult).then(resolve, reject)
      }
      return (...args: unknown[]) => {
        mockCalls.push(`${head}.${prop}(${args.map(a => JSON.stringify(a)).join(', ')})`)
        return proxy
      }
    },
  })
  return proxy
}

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => mockChain(`from:${table}`),
    rpc: (name: string, args: unknown) => {
      mockCalls.push(`rpc:${name}(${JSON.stringify(args)})`)
      return Promise.resolve(mockResult)
    },
  },
}))

const { toast } = jest.requireMock('../lib/toast') as { toast: { error: jest.Mock; show: jest.Mock } }
const ERR = { message: 'nope' }

const CLUB = {
  id: 'c1', name: 'Eastside Sand', description: 'Weekly sand', avatar_url: 'old/a.jpg', cover_url: null,
  major_city_id: 3, major_cities: { id: 3, display_name: 'Springfield', city_name: 'Springfield', admin_region: 'IL', country_code: 'US' },
  location_name: null, location_address: null, latitude: null, longitude: null, place_id: null,
  club_members: [{ club_id: 'c1', user_id: 'u1', role: 'owner', joined_at: 'x', game_alerts: true, profiles: null }],
} as unknown as ClubWithDetails

beforeEach(() => {
  __resetQueryCache()
  mockCalls = []
  mockResult = { data: null, error: null }
  toast.error.mockClear()
  toast.show.mockClear()
})

/** Renders a hook once and hands back its latest value. */
function hookOf<T>(use: () => T): { current: T } {
  const ref = { current: undefined as unknown as T }
  function Harness() {
    const v = use()
    ref.current = v
    useEffect(() => { ref.current = v })
    return null
  }
  render(<Harness />)
  return ref
}

describe('club post writes', () => {
  it('likes, unlikes, comments and posts with the exact rows', async () => {
    await setClubPostLike('p1', 'u1', true)
    await setClubPostLike('p1', 'u1', false)
    await addClubPostComment('p1', 'u1', 'Nice')
    await createClubPost('c1', 'u1', 'Hello')
    expect(mockCalls).toEqual([
      'from:club_post_likes.insert({"club_post_id":"p1","user_id":"u1"})',
      'from:club_post_likes.delete()',
      'from:club_post_likes.eq("club_post_id", "p1")',
      'from:club_post_likes.eq("user_id", "u1")',
      'from:club_post_comments.insert({"club_post_id":"p1","user_id":"u1","body":"Nice"})',
      'from:club_posts.insert({"club_id":"c1","created_by":"u1","body":"Hello"})',
    ])
  })

  it('throw the Supabase error', async () => {
    mockResult = { error: ERR }
    await expect(setClubPostLike('p1', 'u1', true)).rejects.toBe(ERR)
    await expect(addClubPostComment('p1', 'u1', 'x')).rejects.toBe(ERR)
    await expect(createClubPost('c1', 'u1', 'x')).rejects.toBe(ERR)
  })
})

describe('membership', () => {
  it('joins as a member and leaves by club and user', async () => {
    await writeMembership('c1', 'u1', 'join')
    await writeMembership('c1', 'u1', 'leave')
    expect(mockCalls).toEqual([
      'from:club_members.insert({"club_id":"c1","user_id":"u1","role":"member"})',
      'from:club_members.delete()',
      'from:club_members.eq("club_id", "c1")',
      'from:club_members.eq("user_id", "u1")',
    ])
    mockResult = { error: ERR }
    await expect(writeMembership('c1', 'u1', 'join')).rejects.toBe(ERR)
  })

  it('game alerts go through set_club_game_alerts and toast either way', async () => {
    const h = hookOf(() => useClubGameAlerts('c1', 'Eastside Sand'))
    await act(async () => { await h.current.mutate(false) })
    expect(mockCalls).toEqual(['rpc:set_club_game_alerts({"p_club_id":"c1","p_on":false})'])
    expect(toast.show).toHaveBeenCalledWith({ message: 'New game alerts from Eastside Sand are off', variant: 'success' })
    mockResult = { error: ERR }
    await act(async () => { await h.current.mutate(true).catch(() => {}) })
    expect(toast.error).toHaveBeenCalledWith("Couldn't change game alerts", expect.objectContaining({ message: 'nope' }))
  })
})

describe('edit, style, photo, delete', () => {
  it('edit saves the clubs row by id and toasts a failure', async () => {
    const onSaved = jest.fn()
    const h = hookOf(() => useClubEdit(CLUB, onSaved))
    act(() => { h.current.start() })
    await act(async () => { await h.current.save() })
    expect(mockCalls).toEqual([
      'from:clubs.update({"name":"Eastside Sand","description":"Weekly sand","major_city_id":3,"location_name":null,"location_address":null,"latitude":null,"longitude":null,"place_id":null})',
      'from:clubs.eq("id", "c1")',
    ])
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(h.current.editing).toBe(false)

    mockResult = { error: ERR }
    act(() => { h.current.start() })
    await act(async () => { await h.current.save() })
    expect(toast.error).toHaveBeenCalledWith("Couldn't save the club", ERR)
    expect(h.current.editing).toBe(true)
    expect(h.current.saving).toBe(false)
    expect(onSaved).toHaveBeenCalledTimes(1)
  })

  it('style saves colors and layout, toasts, and toasts a failure', async () => {
    const onSaved = jest.fn()
    const h = hookOf(() => useClubStyle('c1', onSaved))
    await act(async () => { await h.current.save(['#112233'], 'split' as never) })
    expect(mockCalls).toEqual([
      'from:clubs.update({"colors":["#112233"],"color_layout":"split"})',
      'from:clubs.eq("id", "c1")',
    ])
    expect(toast.show).toHaveBeenCalledWith({ variant: 'success', message: CLUB_STYLE_COPY.saved })
    expect(onSaved).toHaveBeenCalledTimes(1)
    mockResult = { error: ERR }
    await act(async () => { await h.current.save(null, 'split' as never) })
    expect(toast.error).toHaveBeenCalledWith(CLUB_STYLE_COPY.saveFailed, ERR)
    expect(onSaved).toHaveBeenCalledTimes(1)
  })

  it('a new photo points the club at its path; a failure toasts and returns false', async () => {
    const blob = {} as Blob
    await expect(uploadClubPhoto(CLUB, 'avatar', blob, 'image/jpeg')).resolves.toBe(true)
    expect(mockCalls).toEqual([
      'from:clubs.update({"avatar_url":"club-1/avatar-1.jpg"})',
      'from:clubs.eq("id", "c1")',
    ])
    mockCalls = []
    await uploadClubPhoto(CLUB, 'cover', blob, 'image/png')
    expect(mockCalls[0]).toBe('from:clubs.update({"cover_url":"club-1/avatar-1.jpg"})')
    mockResult = { error: ERR }
    await expect(uploadClubPhoto(CLUB, 'avatar', blob, 'image/jpeg')).resolves.toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Couldn't upload the photo", ERR)
  })

  it('delete removes the club by id, leaves, and toasts a failure without leaving', async () => {
    const onDeleted = jest.fn()
    const h = hookOf(() => useDeleteClub('c1', onDeleted))
    await act(async () => { await h.current.confirm() })
    expect(mockCalls).toEqual(['from:clubs.delete()', 'from:clubs.eq("id", "c1")'])
    expect(onDeleted).toHaveBeenCalledTimes(1)
    mockResult = { error: ERR }
    act(() => { h.current.open() })
    await act(async () => { await h.current.confirm() })
    expect(toast.error).toHaveBeenCalledWith("Couldn't delete the club", ERR)
    expect(h.current.visible).toBe(true)
    expect(onDeleted).toHaveBeenCalledTimes(1)
  })
})

describe('polls', () => {
  it('create_club_poll gets the trimmed question and ISO close time; vote_club_poll the picks', async () => {
    mockResult = { data: 'post-9', error: null }
    const h = hookOf(() => useClubPollActions('c1'))
    let id: unknown
    await act(async () => {
      id = await h.current.createPoll({
        clubId: 'c1', question: '  When?  ', kind: 'time' as never, options: [{ label: 'Sat', starts_at: '2030-01-05T15:00:00.000Z' }],
        multi: true, closesAt: new Date('2030-01-04T00:00:00.000Z'), notify: false,
      })
    })
    expect(id).toBe('post-9')
    await act(async () => {
      await h.current.createPoll({ clubId: 'c1', question: 'Q', kind: 'text' as never, options: [], multi: false, closesAt: null, notify: true })
    })
    await act(async () => { await h.current.vote('post-9', ['o1', 'o2']) })
    expect(mockCalls).toEqual([
      'rpc:create_club_poll({"p_club_id":"c1","p_question":"When?","p_kind":"time","p_options":[{"label":"Sat","starts_at":"2030-01-05T15:00:00.000Z"}],"p_multi":true,"p_closes_at":"2030-01-04T00:00:00.000Z","p_notify":false})',
      'rpc:create_club_poll({"p_club_id":"c1","p_question":"Q","p_kind":"text","p_options":[],"p_multi":false,"p_notify":true})',
      'rpc:vote_club_poll({"p_post_id":"post-9","p_option_ids":["o1","o2"]})',
    ])
  })

  it('a failed vote toasts', async () => {
    mockResult = { error: ERR }
    const h = hookOf(() => useClubPollActions('c1'))
    await act(async () => { await Promise.resolve(h.current.vote('p', ['o'])).catch(() => {}) })
    expect(toast.error).toHaveBeenCalledWith("Couldn't save your vote", expect.objectContaining({ message: 'nope' }))
  })
})

describe('my clubs (left rail)', () => {
  it('reads the first 12 by join date and drops missing clubs', async () => {
    mockResult = { data: [{ club: { id: 'c1', name: 'A', avatar_url: null, colors: null, color_layout: null } }, { club: null }], error: null }
    const h = hookOf(() => useMyClubsBrief('u1', true))
    await act(async () => { await new Promise(r => setTimeout(r, 0)) })
    expect(mockCalls).toEqual([
      'from:club_members.select("club:clubs(id, name, avatar_url, colors, color_layout)")',
      'from:club_members.eq("user_id", "u1")',
      'from:club_members.order("joined_at", {"ascending":true})',
      'from:club_members.limit(12)',
    ])
    expect(h.current.map(c => c.id)).toEqual(['c1'])
  })
})
