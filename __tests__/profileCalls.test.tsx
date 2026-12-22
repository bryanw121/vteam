import React, { useEffect } from 'react'
import { act, render } from '@testing-library/react-native'
import { __resetQueryCache, getQueryData, setQueryData } from '../lib/query'
import { fetchCheersReceived, fetchCheersSummary, fetchUpcomingHosted, fetchUserProfile } from '../hooks/profile/api'
import { fetchEventHistoryPage } from '../hooks/history/api'
import { myProfileKey, useMyProfile } from '../hooks/useMyProfile'
import { friendsKey, useFriendActions, useFriends } from '../hooks/useFriends'
import { useFriendsGoing } from '../hooks/useFriendsGoing'
import { usePlayedWith } from '../hooks/usePlayedWith'
import { badgesKey, useBadges } from '../hooks/useBadges'
import { useBadgeArt } from '../hooks/useBadgeArt'
import { usePointsBalance } from '../hooks/usePoints'
import { reportUser } from '../hooks/useReportUser'
import { userSettingsKey } from '../hooks/settings/store'
import type { FriendAction, FriendsData, Profile, UserBadge } from '../types'

/**
 * Characterization tests for every profile and friends Supabase call (refactor 5/12,
 * ideas/refactor-plan.md): the exact chain each one sends and what happens on a `{ error }`,
 * pinned before the calls move into hooks/profile, hooks/friends and hooks/history api.ts.
 * The move must keep every assertion here unchanged.
 */

jest.mock('expo-router', () => ({ useFocusEffect: () => {} }))
jest.mock('../lib/sentry', () => ({ Sentry: { captureException: jest.fn() } }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'u1', isGuest: false, loading: false }) }))

type Result = { data?: unknown; error?: { message: string; code?: string } | null; count?: number | null }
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
  supabase: {
    from: (table: string) => mockChain(table),
    rpc: (name: string, args: unknown) => {
      mockCalls.push(`rpc:${name}(${JSON.stringify(args) ?? ''})`)
      return Promise.resolve(mockTake(name))
    },
  },
}))

const { track } = jest.requireMock('../lib/analytics') as { track: jest.Mock }
const ERR = { message: 'nope' }
const NOW = new Date('2030-01-05T15:00:00.000Z')
const BRIEF = 'id, username, first_name, last_name, avatar_url, selected_border'
const PROFILE_COLUMNS = 'id, username, first_name, last_name, avatar_url, position, skill_level, created_at, selected_border, selected_card_bg, bio'
const ROW = { id: 'u1', username: 'bryan', first_name: 'B', last_name: null, avatar_url: null, position: ['setter'], skill_level: 'bb', created_at: 'x' }

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW.getTime())
  __resetQueryCache()
  mockCalls = []
  mockQueued = {}
  track.mockClear()
})
afterEach(() => { jest.restoreAllMocks() })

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
const settle = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve() })
/** Calls on one table or RPC (reads that run side by side start in no promised order). */
const callsOn = (name: string) => mockCalls.filter(c => c.startsWith(`${name}.`) || c.startsWith(`rpc:${name}(`))
/** ISO times that depend on the clock, blanked. */
const noTimes = (calls: string[]) => calls.map(c => c.replace(/"\d{4}-\d\d-\d\dT[\d:.]+Z"/g, '"<now>"'))

describe('my profile', () => {
  it('reads the public columns by id, and a failure is the query error', async () => {
    mockQueued = { profiles: [{ data: ROW, error: null }] }
    const h = hookOf(() => useMyProfile())
    await settle()
    expect(callsOn('profiles')).toEqual([`profiles.select("${PROFILE_COLUMNS}")`, 'profiles.eq("id", "u1")', 'profiles.single()'])
    expect(h.current.profile).toMatchObject({ id: 'u1', username: 'bryan', bio: null, notification_prefs: null })

    __resetQueryCache()
    mockQueued = { profiles: [{ data: null, error: ERR }] }
    const failed = hookOf(() => useMyProfile())
    await settle()
    expect(failed.current.profile).toBeUndefined()
    expect(failed.current.error).toMatchObject(ERR)
  })

  it('saves public columns on profiles and the switches on user_settings, settings first', async () => {
    setQueryData(myProfileKey('u1'), { ...ROW, bio: null, notification_prefs: null } as unknown as Profile)
    setQueryData(userSettingsKey('u1'), { user_id: 'u1', notification_prefs: null })
    const h = hookOf(() => useMyProfile())
    let ok: unknown
    await act(async () => { ok = await h.current.updateProfile({ bio: 'Setter', notification_prefs: { club_poll: false } as never }) })
    expect(ok).toBe(true)
    expect(noTimes(mockCalls)).toEqual([
      'user_settings.upsert({"user_id":"u1","notification_prefs":{"club_poll":false},"updated_at":"<now>"}, {"onConflict":"user_id"})',
      'profiles.update({"bio":"Setter"})',
      'profiles.eq("id", "u1")',
    ])
  })

  it('a failed switch save never reaches profiles, rolls back and resolves false', async () => {
    setQueryData(myProfileKey('u1'), { ...ROW, bio: 'old', notification_prefs: null } as unknown as Profile)
    setQueryData(userSettingsKey('u1'), { user_id: 'u1', notification_prefs: null })
    mockQueued = { user_settings: [{ error: ERR }] }
    const h = hookOf(() => useMyProfile())
    let ok: unknown
    await act(async () => { ok = await h.current.updateProfile({ bio: 'new', notification_prefs: {} as never }) })
    expect(ok).toBe(false)
    expect(callsOn('profiles')).toEqual([])
    expect(getQueryData<Profile>(myProfileKey('u1'))?.bio).toBe('old')

    mockQueued = { profiles: [{ error: ERR }] }
    await act(async () => { ok = await h.current.updateProfile({ bio: 'new' }) })
    expect(ok).toBe(false)
    expect(getQueryData<Profile>(myProfileKey('u1'))?.bio).toBe('old')
  })

  it('counts the cheers received by type, and throws', async () => {
    mockQueued = { cheers: [{ data: [{ cheer_type: 'spike' }, { cheer_type: 'spike' }], error: null }, { error: ERR }] }
    await expect(fetchCheersReceived('u1')).resolves.toEqual({ total: 2, byType: { spike: 2 } })
    expect(mockCalls).toEqual(['cheers.select("cheer_type")', 'cheers.eq("receiver_id", "u1")'])
    await expect(fetchCheersReceived('u1')).rejects.toBe(ERR)
  })
})

describe('another player, cheers, points', () => {
  it('the profile page reads the row, the cheers count and the pinned badges', async () => {
    mockQueued = { profiles: [{ data: ROW, error: null }], cheers: [{ data: null, error: null, count: 3 }], user_badges: [{ data: null, error: null }] }
    await expect(fetchUserProfile('p2')).resolves.toMatchObject({ totalCheers: 3, displayBadges: [], avatarUri: null })
    expect(callsOn('profiles')).toEqual([`profiles.select("${PROFILE_COLUMNS}")`, 'profiles.eq("id", "p2")', 'profiles.maybeSingle()'])
    expect(callsOn('cheers')).toEqual(['cheers.select("id", {"count":"exact","head":true})', 'cheers.eq("receiver_id", "p2")'])
    expect(callsOn('user_badges')).toEqual([
      'user_badges.select("id, user_id, badge_type, tier, awarded_at, display_order, display_tier")',
      'user_badges.eq("user_id", "p2")',
      'user_badges.not("display_order", "is", null)',
      'user_badges.order("display_order", {"ascending":true})',
    ])
    mockQueued = { profiles: [{ data: ROW, error: null }], cheers: [{ error: ERR }] }
    await expect(fetchUserProfile('p2')).rejects.toBe(ERR)
    mockQueued = { profiles: [{ data: ROW, error: null }], user_badges: [{ error: ERR }] }
    await expect(fetchUserProfile('p2')).rejects.toBe(ERR)
  })

  it('the cheers page reads what was received and how many were given', async () => {
    await expect(fetchCheersSummary('u1')).resolves.toEqual({ totalReceived: 0, totalGiven: 0, counts: {} })
    expect([...mockCalls].sort()).toEqual([
      'cheers.eq("giver_id", "u1")',
      'cheers.eq("receiver_id", "u1")',
      'cheers.select("cheer_type")',
      'cheers.select("id", {"count":"exact","head":true})',
    ])
    mockQueued = { cheers: [{ data: [], error: null }, { error: ERR }] }
    await expect(fetchCheersSummary('u1')).rejects.toBe(ERR)
  })

  it('points: the balance, 0 without a row, and the error', async () => {
    mockQueued = { point_balances: [{ data: { balance: 40 }, error: null }, { data: null, error: null }, { error: ERR }] }
    const a = hookOf(() => usePointsBalance('a'))
    await settle()
    expect(mockCalls).toEqual(['point_balances.select("balance")', 'point_balances.eq("user_id", "a")', 'point_balances.maybeSingle()'])
    expect(a.current.data).toBe(40)
    const b = hookOf(() => usePointsBalance('b'))
    await settle()
    expect(b.current.data).toBe(0)
    const c = hookOf(() => usePointsBalance('c'))
    await settle()
    expect(c.current.error).toMatchObject(ERR)
  })

  it('a report trims the details, sends nothing for blank ones, and is tracked only when it lands', async () => {
    mockQueued = { report_user: [{ data: 'r1', error: null }, { data: 'r2', error: null }, { error: ERR }] }
    await expect(reportUser({ targetId: 'p2', kind: 'profile', reason: 'spam', details: '  rude  ' } as never)).resolves.toBe('r1')
    await expect(reportUser({ targetId: 'p2', kind: 'message', contextId: 'm1', reason: 'spam', details: ' ' } as never)).resolves.toBe('r2')
    expect(mockCalls).toEqual([
      'rpc:report_user({"p_target":"p2","p_kind":"profile","p_context_id":null,"p_reason":"spam","p_details":"rude"})',
      'rpc:report_user({"p_target":"p2","p_kind":"message","p_context_id":"m1","p_reason":"spam"})',
    ])
    expect(track).toHaveBeenCalledTimes(2)
    await expect(reportUser({ targetId: 'p2', kind: 'profile', reason: 'spam' } as never)).rejects.toBe(ERR)
    expect(track).toHaveBeenCalledTimes(2)
  })
})

describe('badges', () => {
  const badge = (type: string, order: number | null): UserBadge =>
    ({ id: type, user_id: 'u1', badge_type: type, tier: 1, awarded_at: 'x', display_order: order, display_tier: null }) as unknown as UserBadge

  it('reads my badges pinned first, and the award check runs once until forced', async () => {
    mockQueued = { user_badges: [{ data: [badge('a', 1)], error: null }], award_my_badges: [{ data: [], error: null }, { error: ERR }, { data: [badge('b', null)], error: null }] }
    const h = hookOf(() => useBadges())
    await settle()
    expect(mockCalls).toEqual([
      'user_badges.select("id, user_id, badge_type, tier, awarded_at, display_order, display_tier")',
      'user_badges.eq("user_id", "u1")',
      'user_badges.order("display_order", {"ascending":true,"nullsFirst":false})',
    ])
    mockCalls = []
    await act(async () => { await h.current.checkBadges({} as Profile) })
    await act(async () => { await h.current.checkBadges({} as Profile) })
    expect(mockCalls).toEqual(['rpc:award_my_badges()'])
    // A failed check is silent and changes nothing.
    await act(async () => { await h.current.checkBadges({} as Profile, true) })
    expect(h.current.badges.map(b => b.badge_type)).toEqual(['a'])
    await act(async () => { await h.current.checkBadges({} as Profile, true) })
    expect(h.current.badges.map(b => b.badge_type).sort()).toEqual(['a', 'b'])
  })

  it('pinning clears the slot, then sets it; unpinning only sets; a failure rolls back', async () => {
    setQueryData(badgesKey('u1'), [badge('a', 1), badge('b', null)])
    const h = hookOf(() => useBadges())
    await settle()
    mockCalls = []
    await act(async () => { await h.current.setDisplaySlot('b', 1, 2) })
    await act(async () => { await h.current.setDisplaySlot('b', null) })
    expect(mockCalls).toEqual([
      'user_badges.update({"display_order":null})',
      'user_badges.eq("user_id", "u1")',
      'user_badges.eq("display_order", 1)',
      'user_badges.neq("badge_type", "b")',
      'user_badges.update({"display_order":1,"display_tier":2})',
      'user_badges.eq("user_id", "u1")',
      'user_badges.eq("badge_type", "b")',
      'user_badges.update({"display_order":null,"display_tier":null})',
      'user_badges.eq("user_id", "u1")',
      'user_badges.eq("badge_type", "b")',
    ])
    act(() => { setQueryData(badgesKey('u1'), [badge('a', 1), badge('b', null)]) })
    mockCalls = []
    mockQueued = { user_badges: [{ error: ERR }, { data: [badge('a', 1), badge('b', null)], error: null }] }
    await act(async () => { await h.current.setDisplaySlot('b', 1) })
    await settle()
    expect(mockCalls.filter(c => c.includes('.update('))).toEqual(['user_badges.update({"display_order":null})'])
    expect(getQueryData<UserBadge[]>(badgesKey('u1'))?.map(b => b.display_order)).toEqual([1, null])
  })

  it('badge art: rows by type and tier; a missing table reads as none', async () => {
    mockQueued = { badge_art: [{ data: [{ badge_type: 'a', tier: 2, image_url: 'x.png' }, { badge_type: 'b', tier: 1, image_url: null }], error: null }] }
    const h = hookOf(() => useBadgeArt())
    await settle()
    expect(mockCalls).toEqual(['badge_art.select("badge_type, tier, image_url")'])
    expect(h.current).toEqual({ a: { 2: 'x.png' } })
    __resetQueryCache()
    mockQueued = { badge_art: [{ error: { message: 'no table', code: 'PGRST205' } }] }
    const none = hookOf(() => useBadgeArt())
    await settle()
    expect(none.current).toEqual({})
  })
})

describe('friends', () => {
  const friend = { friend_id: 'f1', is_best_friend: true, created_at: 'x', profile: null }

  it('reads my friendships and the pending requests, split by direction', async () => {
    mockQueued = {
      friendships: [{ data: [friend], error: null }],
      friend_requests: [{ data: [
        { id: 'r1', requester_id: 'p2', addressee_id: 'u1', created_at: 'x', requester: { id: 'p2' }, addressee: { id: 'u1' } },
        { id: 'r2', requester_id: 'u1', addressee_id: 'p3', created_at: 'x', requester: { id: 'u1' }, addressee: { id: 'p3' } },
      ], error: null }],
    }
    const h = hookOf(() => useFriends())
    await settle()
    expect(callsOn('friendships')).toEqual([
      `friendships.select("friend_id, is_best_friend, created_at, profile:profiles!friendships_friend_id_fkey (${BRIEF})")`,
      'friendships.eq("user_id", "u1")',
    ])
    expect(callsOn('friend_requests')).toEqual([
      `friend_requests.select("id, requester_id, addressee_id, created_at, requester:profiles!friend_requests_requester_id_fkey (${BRIEF}), addressee:profiles!friend_requests_addressee_id_fkey (${BRIEF})")`,
      'friend_requests.eq("status", "pending")',
    ])
    expect(h.current.data.incoming).toEqual([{ id: 'r1', requester_id: 'p2', addressee_id: 'u1', created_at: 'x', other: { id: 'p2' } }])
    expect(h.current.data.outgoing[0].other).toEqual({ id: 'p3' })
  })

  it.each([['friendships'], ['friend_requests']])('a failed %s read is the query error', async table => {
    mockQueued = { [table]: [{ error: ERR }] }
    const h = hookOf(() => useFriends())
    await settle()
    expect(h.current.hasData).toBe(false)
    expect(h.current.error).toMatchObject(ERR)
  })

  it('every action is one RPC, and a failure comes back rolled back', async () => {
    const start: FriendsData = { friends: [friend], incoming: [], outgoing: [] }
    setQueryData(friendsKey('u1'), start)
    const h = hookOf(() => useFriendActions())
    const actions: FriendAction[] = [
      { kind: 'send', userId: 'p2' },
      { kind: 'cancel', userId: 'p2' },
      { kind: 'respond', requestId: 'r1', accept: true },
      { kind: 'remove', userId: 'f1' },
      { kind: 'best', userId: 'f1', best: false },
    ]
    for (const a of actions) await act(async () => { expect(await h.current.run(a)).toBeNull() })
    expect(mockCalls.filter(c => c.startsWith('rpc:'))).toEqual([
      'rpc:send_friend_request({"p_user_id":"p2"})',
      'rpc:cancel_friend_request({"p_user_id":"p2"})',
      'rpc:respond_friend_request({"p_request_id":"r1","p_accept":true})',
      'rpc:remove_friend({"p_user_id":"f1"})',
      'rpc:set_best_friend({"p_user_id":"f1","p_best":false})',
    ])
    act(() => { setQueryData(friendsKey('u1'), start) })
    mockQueued = { remove_friend: [{ error: ERR }] }
    let error: Error | null = null
    await act(async () => { error = await h.current.run({ kind: 'remove', userId: 'f1' }) })
    expect(error).toMatchObject(ERR)
    expect(getQueryData<FriendsData>(friendsKey('u1'))).toEqual(start)
  })

  it('played with: one game (20) or the last 90 days (8), each row keyed by its player', async () => {
    mockQueued = { get_played_with: [{ data: [{ user_id: 'p9', games: 2 }], error: null }, { error: ERR }] }
    const h = hookOf(() => usePlayedWith('e1'))
    await settle()
    expect(h.current.rows).toEqual([{ user_id: 'p9', games: 2, id: 'p9' }])
    const recent = hookOf(() => usePlayedWith())
    await settle()
    expect(recent.current.error).toMatchObject(ERR)
    expect(recent.current.rows).toEqual([])
    expect(mockCalls).toEqual(['rpc:get_played_with({"p_event_id":"e1","p_limit":20})', 'rpc:get_played_with({"p_days":90,"p_limit":8})'])
  })

  it('friends going: one RPC for the sorted ids; a missing function reads as none', async () => {
    setQueryData(friendsKey('u1'), { friends: [friend], incoming: [], outgoing: [] })
    const ids = ['e2', 'e1', 'e2']
    mockQueued = { get_friends_going: [{ data: [{ event_id: 'e1', user_id: 'f1', username: 'f', first_name: 'F', avatar_url: '', is_best_friend: true }], error: null }] }
    const h = hookOf(() => useFriendsGoing(ids))
    await settle()
    expect(callsOn('get_friends_going')).toEqual(['rpc:get_friends_going({"p_event_ids":["e1","e2"]})'])
    expect(h.current.get('e1')?.map(f => f.user_id)).toEqual(['f1'])
    const other = ['e3']
    mockQueued = { get_friends_going: [{ error: { message: 'no function', code: 'PGRST202' } }] }
    const none = hookOf(() => useFriendsGoing(other))
    await settle()
    expect(none.current.size).toBe(0)
  })
})

describe('games I played and host', () => {
  const ORDER = ['events.order("event_date", {"ascending":false})', 'events.order("id", {"ascending":false})', 'events.limit(21)']

  const NOT_CANCELLED = 'events.is("cancelled_at", null)'

  it('played, hosted and upcoming hosted read events with these filters', async () => {
    await fetchEventHistoryPage('attended', 'u1', null)
    expect(noTimes(mockCalls).slice(1)).toEqual([
      'events.eq("event_attendees.user_id", "u1")', 'events.eq("event_attendees.status", "attending")', 'events.lt("event_date", "<now>")', NOT_CANCELLED, ...ORDER,
    ])
    mockCalls = []
    await fetchEventHistoryPage('hosted-past', 'u1', null)
    expect(noTimes(mockCalls).slice(1)).toEqual(['events.eq("created_by", "u1")', 'events.lt("event_date", "<now>")', NOT_CANCELLED, ...ORDER])
    mockCalls = []
    await expect(fetchUpcomingHosted('u1')).resolves.toEqual([])
    expect(noTimes(mockCalls).slice(1)).toEqual([
      'events.eq("created_by", "u1")', NOT_CANCELLED, 'events.gte("event_date", "<now>")', 'events.order("event_date", {"ascending":true})',
    ])
    mockQueued = { events: [{ error: ERR }] }
    await expect(fetchUpcomingHosted('u1')).rejects.toBe(ERR)
  })
})
