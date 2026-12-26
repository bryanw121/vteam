/**
 * What a friend button does (refactor 11/12 part 3d, characterization): on another player's
 * profile (the full button) and on a Played with row (the compact pill). Guests are asked to sign
 * in, a loading list shows a busy Add friend, each status shows its own button, every action sends
 * the same friend RPC, success and failure are reported through `onMessage`, `friend_request_sent`
 * is counted with where it came from, and each row keeps its own pending state. The real friends
 * hooks run over a mocked api, so moving the button's data out of it can't change any of this.
 */
import React from 'react'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import { FRIEND_COPY, GENERIC_ERROR_MESSAGE } from '../constants'
import type { FriendsData, PlayedWithRow, ProfileBrief } from '../types'

const mockTrack = jest.fn()
const mockSignIn = jest.fn()
const mockRunAction = jest.fn()
const mockFetchFriends = jest.fn()
let mockGuest = false

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useFocusEffect: () => {} }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }))
jest.mock('../lib/analytics', () => ({ track: (...a: unknown[]) => mockTrack(...a) }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: mockGuest ? null : 'me', isGuest: mockGuest }) }))
jest.mock('../hooks/useRequireSignIn', () => ({ useRequireSignIn: () => () => { mockSignIn(); return false } }))
jest.mock('../hooks/useNeedsConnection', () => ({ useNeedsConnection: () => false }))
jest.mock('../hooks/friends/api', () => ({
  fetchFriends: (id: string) => mockFetchFriends(id),
  runFriendAction: (a: unknown) => mockRunAction(a),
  fetchPlayedWith: () => Promise.resolve([]),
}))
const mockToast = jest.fn()
jest.mock('../lib/toast', () => ({ ...jest.requireActual('../lib/toast'), toast: { show: (m: unknown) => mockToast(m), error: jest.fn() } }))
jest.mock('../hooks/useSilencedUsers', () => ({ useSilencedUsers: () => ({ silencedUserIds: new Set<string>() }) }))

import { FriendButton } from '../components/profile/FriendButton'
import { PlayedWithCard } from '../components/profile/PlayedWithCard'
import { useFriendButton } from '../hooks/useFriendButton'
import { __resetQueryCache } from '../lib/query'
import FriendsScreen from '../app/(app)/(tabs)/settings/friends'
import { BEST_FRIEND_LIMIT } from '../constants'

const brief = (id: string, first: string): ProfileBrief =>
  ({ id, first_name: first, last_name: 'Test', username: first.toLowerCase(), avatar_url: null, selected_border: null } as unknown as ProfileBrief)

const FRIENDS: FriendsData = {
  friends: [
    { friend_id: 'u5', is_best_friend: true, created_at: '2026-11-01T00:00:00Z', profile: brief('u5', 'Bea') },
    { friend_id: 'u6', is_best_friend: false, created_at: '2026-11-01T00:00:00Z', profile: brief('u6', 'Cal') },
  ],
  incoming: [{ id: 'r4', requester_id: 'u4', addressee_id: 'me', created_at: '2026-12-01T00:00:00Z', other: brief('u4', 'Dee') }],
  outgoing: [{ id: 'r3', requester_id: 'me', addressee_id: 'u3', created_at: '2026-12-01T00:00:00Z', other: brief('u3', 'Eli') }],
} as unknown as FriendsData

/** The profile's button, as `app/(app)/profile/[id].tsx` draws it. */
function Profile({ userId, onMessage }: { userId: string; onMessage: (m: string, v: string) => void }) {
  return <FriendButton userId={userId} profile={brief(userId, 'Ana')} onMessage={onMessage} useFriendButton={useFriendButton} />
}

const row = (id: string, first: string): PlayedWithRow => ({
  user_id: id, first_name: first, last_name: 'Test', username: first.toLowerCase(), avatar_url: null, selected_border: null,
  games_together: 2, last_played_at: '2026-12-01T18:00:00', request_pending: false,
} as unknown as PlayedWithRow)

/** Played with rows, as Settings → Friends draws them. */
function Rows({ rows, onMessage }: { rows: PlayedWithRow[]; onMessage: (m: string, v: string) => void }) {
  return <PlayedWithCard rows={rows} surface="friends" initial={8} onOpenProfile={() => {}} onFriendMessage={onMessage} useFriendButton={useFriendButton} />
}

jest.setTimeout(30_000)

beforeEach(() => {
  __resetQueryCache()
  mockGuest = false
  ;[mockTrack, mockSignIn, mockRunAction, mockFetchFriends, mockToast].forEach(m => m.mockReset())
  mockFetchFriends.mockResolvedValue(FRIENDS)
  mockRunAction.mockResolvedValue(null)
})

const loaded = async (view: ReturnType<typeof render>) =>
  waitFor(() => expect(view.queryByTestId('friend-button-loading')).toBeNull(), { timeout: 10_000 })

describe('Friend button on a profile', () => {
  it('a guest sees Add friend, which asks them to sign in and sends nothing', () => {
    mockGuest = true
    const view = render(<Profile userId="u2" onMessage={jest.fn()} />)
    fireEvent.press(view.getByTestId('friend-button-add'))
    expect(mockSignIn).toHaveBeenCalledTimes(1)
    expect(mockRunAction).not.toHaveBeenCalled()
    expect(mockFetchFriends).not.toHaveBeenCalled()
  })

  it('shows a busy Add friend until my friends list has loaded, then nothing on my own profile', async () => {
    let resolve: (d: FriendsData) => void = () => {}
    mockFetchFriends.mockReturnValue(new Promise<FriendsData>(r => { resolve = r }))
    const view = render(<Profile userId="u2" onMessage={jest.fn()} />)
    expect(view.getByTestId('friend-button-loading')).toBeTruthy()
    await act(async () => { resolve(FRIENDS) })
    expect(view.getByTestId('friend-button-add')).toBeTruthy()
    const mine = render(<Profile userId="me" onMessage={jest.fn()} />)
    expect(mine.toJSON()).toBeNull()
  })

  it('Add friend sends the request, counts it from the profile, and says so', async () => {
    const onMessage = jest.fn()
    const view = render(<Profile userId="u2" onMessage={onMessage} />)
    await loaded(view)
    fireEvent.press(view.getByTestId('friend-button-add'))
    await waitFor(() => expect(onMessage).toHaveBeenCalledWith('Friend request sent', 'success'), { timeout: 10_000 })
    expect(mockRunAction).toHaveBeenCalledWith({ kind: 'send', userId: 'u2', profile: brief('u2', 'Ana') })
    expect(mockTrack).toHaveBeenCalledWith(ANALYTICS_EVENTS.friendRequestSent, { from: 'profile' })
  })

  it('a refused request says why (or the generic message), and is not counted', async () => {
    const onMessage = jest.fn()
    mockRunAction.mockRejectedValueOnce(Object.assign(new Error('friend request limit reached'), { code: 'PT429' }))
    const view = render(<Profile userId="u2" onMessage={onMessage} />)
    await loaded(view)
    fireEvent.press(view.getByTestId('friend-button-add'))
    await waitFor(() => expect(onMessage).toHaveBeenCalledWith(FRIEND_COPY.limitReached, 'error'), { timeout: 10_000 })
    mockRunAction.mockRejectedValueOnce(new Error('boom'))
    await waitFor(() => expect(view.getByTestId('friend-button-add')).toBeTruthy(), { timeout: 10_000 })
    fireEvent.press(view.getByTestId('friend-button-add'))
    await waitFor(() => expect(onMessage).toHaveBeenCalledWith(GENERIC_ERROR_MESSAGE, 'error'), { timeout: 10_000 })
    expect(mockTrack).not.toHaveBeenCalledWith(ANALYTICS_EVENTS.friendRequestSent, expect.anything())
  })

  it('Requested asks before cancelling, and Keep cancels nothing', async () => {
    const onMessage = jest.fn()
    const view = render(<Profile userId="u3" onMessage={onMessage} />)
    await loaded(view)
    fireEvent.press(view.getByTestId('friend-button-requested'))
    expect(view.getByText(FRIEND_COPY.cancelTitle)).toBeTruthy()
    fireEvent.press(view.getByTestId('confirm-dialog-cancel'))
    expect(mockRunAction).not.toHaveBeenCalled()
    fireEvent.press(view.getByTestId('friend-button-requested'))
    fireEvent.press(view.getByTestId('confirm-dialog-confirm'))
    await waitFor(() => expect(mockRunAction).toHaveBeenCalledWith({ kind: 'cancel', userId: 'u3' }), { timeout: 10_000 })
    expect(onMessage).not.toHaveBeenCalled()
  })

  it('an incoming request shows Accept and Decline', async () => {
    const onMessage = jest.fn()
    const view = render(<Profile userId="u4" onMessage={onMessage} />)
    await loaded(view)
    fireEvent.press(view.getByTestId('friend-button-accept'))
    await waitFor(() => expect(onMessage).toHaveBeenCalledWith('You and Ana Test are now friends', 'success'), { timeout: 10_000 })
    expect(mockRunAction).toHaveBeenCalledWith({ kind: 'respond', requestId: 'r4', accept: true })

    __resetQueryCache()
    const other = render(<Profile userId="u4" onMessage={onMessage} />)
    await loaded(other)
    fireEvent.press(other.getByTestId('friend-button-decline'))
    await waitFor(() => expect(mockRunAction).toHaveBeenCalledWith({ kind: 'respond', requestId: 'r4', accept: false }), { timeout: 10_000 })
  })

  it('a friend shows Friends or Best friend; and its sheet sets best friend', async () => {
    const view = render(<Profile userId="u6" onMessage={jest.fn()} />)
    await loaded(view)
    expect(view.getByText(FRIEND_COPY.friends)).toBeTruthy()
    fireEvent.press(view.getByTestId('friend-button-friends'))
    fireEvent(view.getByTestId('friend-best-toggle'), 'valueChange', true)
    await waitFor(() => expect(mockRunAction).toHaveBeenCalledWith({ kind: 'best', userId: 'u6', best: true }), { timeout: 10_000 })

    __resetQueryCache()
    const best = render(<Profile userId="u5" onMessage={jest.fn()} />)
    await loaded(best)
    expect(best.getByText(FRIEND_COPY.bestFriend)).toBeTruthy()
    expect(best.getByLabelText(`${FRIEND_COPY.bestFriend}. Tap for options.`)).toBeTruthy()
  })
})

describe('Friend pill on a Played with row', () => {
  it('shows Add friend, Requested or Accept by status, and nothing for a friend', async () => {
    const view = render(<Rows rows={[row('u2', 'Ana'), row('u3', 'Eli'), row('u4', 'Dee'), row('u6', 'Cal')]} onMessage={jest.fn()} />)
    await loaded(view)
    expect(view.getAllByTestId('played-with-row')).toHaveLength(4)
    expect(view.getAllByTestId('friend-button-add')).toHaveLength(1)
    expect(view.getAllByTestId('friend-button-requested')).toHaveLength(1)
    expect(view.getAllByTestId('friend-button-accept')).toHaveLength(1)
    expect(view.queryByTestId('friend-button-friends')).toBeNull()
    expect(view.queryByTestId('friend-button-decline')).toBeNull()
  })

  it('each row keeps its own pending state, and counts the request from where it was sent', async () => {
    const onMessage = jest.fn()
    let finish: (v: unknown) => void = () => {}
    mockRunAction.mockReturnValueOnce(new Promise(r => { finish = r }))
    const view = render(<Rows rows={[row('u2', 'Ana'), row('u7', 'Gus')]} onMessage={onMessage} />)
    await loaded(view)
    const [first] = view.getAllByTestId('friend-button-add')
    fireEvent.press(first)
    // Optimistic: the first row reads Requested at once while its request is still in flight.
    await waitFor(() => expect(view.getAllByTestId('friend-button-requested')).toHaveLength(1), { timeout: 10_000 })
    expect(view.getAllByTestId('friend-button-add')).toHaveLength(1)
    // The second row's Add friend still sends: a row in flight doesn't hold up another row.
    fireEvent.press(view.getByTestId('friend-button-add'))
    await waitFor(() => expect(mockRunAction).toHaveBeenCalledTimes(2), { timeout: 10_000 })
    expect(mockRunAction).toHaveBeenNthCalledWith(2, { kind: 'send', userId: 'u7', profile: expect.objectContaining({ user_id: 'u7' }) })
    await act(async () => { finish(null) })
    await waitFor(() => expect(onMessage).toHaveBeenCalledTimes(2), { timeout: 10_000 })
    expect(mockTrack).toHaveBeenCalledWith(ANALYTICS_EVENTS.friendRequestSent, { from: 'friends' })
  })

  it('Requested on a row asks before cancelling', async () => {
    const view = render(<Rows rows={[row('u3', 'Eli')]} onMessage={jest.fn()} />)
    await loaded(view)
    fireEvent.press(view.getByTestId('friend-button-requested'))
    fireEvent.press(view.getByTestId('confirm-dialog-confirm'))
    await waitFor(() => expect(mockRunAction).toHaveBeenCalledWith({ kind: 'cancel', userId: 'u3' }), { timeout: 10_000 })
  })
})

describe('Settings → Friends acts like a profile (#792)', () => {
  const screenLoaded = async (view: ReturnType<typeof render>) =>
    waitFor(() => expect(view.getByTestId('friends-screen')).toBeTruthy(), { timeout: 10_000 })

  it('Cancel on a sent request asks first, and Keep cancels nothing', async () => {
    const view = render(<FriendsScreen />)
    await screenLoaded(view)
    fireEvent.press(view.getByTestId('friend-request-cancel'))
    expect(view.getByText(FRIEND_COPY.cancelTitle)).toBeTruthy()
    fireEvent.press(view.getByTestId('confirm-dialog-cancel'))
    expect(mockRunAction).not.toHaveBeenCalled()
    fireEvent.press(view.getByTestId('friend-request-cancel'))
    fireEvent.press(view.getByTestId('confirm-dialog-confirm'))
    await waitFor(() => expect(mockRunAction).toHaveBeenCalledWith({ kind: 'cancel', userId: 'u3' }), { timeout: 10_000 })
  })

  it('Accept says who you are now friends with, in the profile\'s words', async () => {
    const view = render(<FriendsScreen />)
    await screenLoaded(view)
    fireEvent.press(view.getByTestId('friend-request-accept'))
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ message: FRIEND_COPY.nowFriends('Dee Test'), variant: 'success' }), { timeout: 10_000 })
    expect(mockRunAction).toHaveBeenCalledWith({ kind: 'respond', requestId: 'r4', accept: true })
  })

  it('a row in flight leaves the other rows working', async () => {
    mockFetchFriends.mockResolvedValue({
      ...FRIENDS,
      incoming: [...FRIENDS.incoming, { id: 'r8', requester_id: 'u8', addressee_id: 'me', created_at: '2026-12-02T00:00:00Z', other: brief('u8', 'Fay') }],
    })
    let finish: (v: unknown) => void = () => {}
    mockRunAction.mockReturnValueOnce(new Promise(r => { finish = r }))
    const view = render(<FriendsScreen />)
    await screenLoaded(view)
    await waitFor(() => expect(view.getAllByTestId('friend-request-decline')).toHaveLength(2), { timeout: 10_000 })
    fireEvent.press(view.getAllByTestId('friend-request-decline')[0])
    await waitFor(() => expect(mockRunAction).toHaveBeenCalledTimes(1), { timeout: 10_000 })
    // Optimistic: the declined request leaves at once; the other still answers, and its request goes out too.
    await waitFor(() => expect(view.getAllByTestId('friend-request-decline')).toHaveLength(1), { timeout: 10_000 })
    expect(view.getByTestId('friend-request-decline').props.accessibilityState?.disabled).toBeFalsy()
    fireEvent.press(view.getByTestId('friend-request-decline'))
    await waitFor(() => expect(mockRunAction).toHaveBeenCalledTimes(2), { timeout: 10_000 })
    await act(async () => { finish(null) })
  })

  it('a best-friend star at the limit says so without asking the server, on both screens', async () => {
    const full = Array.from({ length: BEST_FRIEND_LIMIT }, (_, i) => ({ friend_id: `b${i}`, is_best_friend: true, created_at: '2026-11-01T00:00:00Z', profile: brief(`b${i}`, `Best${i}`) }))
    mockFetchFriends.mockResolvedValue({ ...FRIENDS, friends: [...FRIENDS.friends, ...full] })
    const view = render(<FriendsScreen />)
    await screenLoaded(view)
    const stars = view.getAllByTestId('friend-best-star')
    const cal = stars.find(s => s.props.accessibilityLabel === 'Mark as best friend')!
    fireEvent.press(cal)
    expect(mockToast).toHaveBeenCalledWith({ message: FRIEND_COPY.bestFriendLimit, variant: 'info' })

    __resetQueryCache()
    const onMessage = jest.fn()
    const profile = render(<Profile userId="u6" onMessage={onMessage} />)
    await loaded(profile)
    fireEvent.press(profile.getByTestId('friend-button-friends'))
    fireEvent(profile.getByTestId('friend-best-toggle'), 'valueChange', true)
    expect(onMessage).toHaveBeenCalledWith(FRIEND_COPY.bestFriendLimit, 'info')
    expect(mockRunAction).not.toHaveBeenCalled()
  })
})
