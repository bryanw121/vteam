/**
 * What "You played with" / "Played with recently" do (refactor 11/12 part 3c, characterization):
 * Settings → Friends lists the last 90 days' players once the friends list has loaded, a game's
 * recap lists that game's players, a row opens the player's profile, "See all N" shows the rest,
 * Add friend's result is toasted, and `played_with_shown` is counted once. Rendered through the
 * Friends screen and the recap cards, so moving the card's data out of it can't change them.
 */
import React from 'react'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import { routes } from '../utils/routes'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import type { EventRecapApi, EventWithDetails, PlayedWithRow } from '../types'

const mockPush = jest.fn()
const mockTrack = jest.fn()
const mockToast = jest.fn()
const mockRun = jest.fn()
const mockPlayedWith = jest.fn()
let mockFriendsLoaded = true

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }))
jest.mock('../lib/analytics', () => ({ track: (...a: unknown[]) => mockTrack(...a) }))
jest.mock('../lib/toast', () => ({ ...jest.requireActual('../lib/toast'), toast: { show: (m: unknown) => mockToast(m), error: jest.fn() } }))
jest.mock('../lib/query', () => ({ ...jest.requireActual('../lib/query'), useFocusRefetch: () => {} }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'me', isGuest: false }) }))
jest.mock('../hooks/useRequireSignIn', () => ({ useRequireSignIn: () => () => true }))
jest.mock('../hooks/useNeedsConnection', () => ({ useNeedsConnection: () => false }))
jest.mock('../hooks/useSilencedUsers', () => ({ useSilencedUsers: () => ({ silencedUserIds: new Set<string>() }) }))
jest.mock('../hooks/useFriends', () => ({
  FRIENDS_PREFIX: 'friends',
  useFriends: () => mockFriendsLoaded
    ? { data: { friends: [], incoming: [], outgoing: [] }, hasData: true, isLoading: false, error: null, refetch: jest.fn(), key: 'friends:list:me' }
    : { data: { friends: [], incoming: [], outgoing: [] }, hasData: false, isLoading: true, error: null, refetch: jest.fn(), key: 'friends:list:me' },
  useFriendActions: () => ({ run: (a: unknown) => mockRun(a), isPending: false }),
}))
jest.mock('../hooks/friends/api', () => ({ fetchPlayedWith: (eventId?: string) => mockPlayedWith(eventId) }))

import { useRouter } from 'expo-router'
import { usePlayedWith } from '../hooks/usePlayedWith'
import { useFriendButton } from '../hooks/useFriendButton'
import { showPlayedWith } from '../utils/playedWith'
import { eventDateMs } from '../hooks/event/derive'
import { openPage } from '../lib/openPage'
import FriendsScreen from '../app/(app)/(tabs)/settings/friends'
import { EventRecapCards } from '../components/event/EventRecapCards'
import { __resetQueryCache } from '../lib/query'

const row = (n: number): PlayedWithRow => ({
  user_id: `u${n}`, first_name: `Player${n}`, last_name: 'Test', username: `p${n}`, avatar_url: null, selected_border: null,
  games_together: n, last_played_at: '2026-12-01T18:00:00', request_pending: false,
} as unknown as PlayedWithRow)

beforeEach(() => {
  __resetQueryCache()
  mockFriendsLoaded = true
  ;[mockPush, mockTrack, mockToast, mockRun, mockPlayedWith].forEach(m => m.mockReset())
})

describe('Settings → Friends: Played with recently', () => {
  it('reads the last 90 days once the friends list has loaded, and shows 8 then See all', async () => {
    mockPlayedWith.mockResolvedValue(Array.from({ length: 10 }, (_, i) => row(i + 1)))
    const view = render(<FriendsScreen />)
    await waitFor(() => expect(view.getAllByTestId('played-with-row')).toHaveLength(8), { timeout: 10_000 })
    expect(mockPlayedWith).toHaveBeenCalledTimes(1)
    expect(mockPlayedWith).toHaveBeenCalledWith(undefined)
    expect(view.getByTestId('played-with-friends')).toBeTruthy()
    expect(mockTrack).toHaveBeenCalledWith(ANALYTICS_EVENTS.playedWithShown, { surface: 'friends', count: 10 })
    fireEvent.press(view.getByTestId('played-with-see-all'))
    expect(view.getAllByTestId('played-with-row')).toHaveLength(10)
    expect(mockTrack.mock.calls.filter(c => c[0] === ANALYTICS_EVENTS.playedWithShown)).toHaveLength(1)
  })

  it('makes no read while the friends list is still loading', () => {
    mockFriendsLoaded = false
    mockPlayedWith.mockResolvedValue([row(1)])
    render(<FriendsScreen />)
    expect(mockPlayedWith).not.toHaveBeenCalled()
  })

  it('a row opens the player, and Add friend toasts its result', async () => {
    mockPlayedWith.mockResolvedValue([row(1)])
    mockRun.mockResolvedValue(null)
    const view = render(<FriendsScreen />)
    await waitFor(() => expect(view.getByTestId('played-with-row')).toBeTruthy())
    fireEvent.press(view.getByTestId('played-with-row'))
    expect(mockPush).toHaveBeenCalledWith(routes.profileOf('u1'))
    fireEvent.press(view.getByTestId('friend-button-add'))
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ message: 'Friend request sent', variant: 'success' }))
  })

  it('draws nothing when nobody qualifies', async () => {
    mockPlayedWith.mockResolvedValue([])
    const view = render(<FriendsScreen />)
    await waitFor(() => expect(mockPlayedWith).toHaveBeenCalled())
    expect(view.queryByTestId('played-with-friends')).toBeNull()
  })
})

describe('A finished game\'s recap: You played with', () => {
  const ended = new Date(Date.now() - 2 * 3_600_000 - 120 * 60_000).toISOString()
  const event = { id: 'e1', title: 'Sand', event_date: ended, duration_minutes: 120, profiles: null } as unknown as EventWithDetails
  const recap = (attended: boolean) => ({
    attended, points: 0, sharing: false, share: jest.fn(),
    recap: { data: { cheers: 0, gamesThisYear: 1, pointsPaid: null } },
    hostNext: { data: null },
  }) as unknown as EventRecapApi
  /**
   * The recap cards as the game page draws them (part 3c moved the read up to it): the page reads
   * this game's players while the card can show and opens a profile with `openPage`.
   */
  function Recap({ attended }: { attended: boolean }) {
    const router = useRouter()
    const enabled = attended && showPlayedWith(eventDateMs(event.event_date) + (event.duration_minutes ?? 120) * 60_000, Date.now())
    const playedWith = usePlayedWith(event.id, { enabled })
    return (
      <EventRecapCards event={event} userId="me" recap={recap(attended)} playedWith={playedWith.rows}
        onOpenProfile={id => openPage(router, routes.profileOf(id))} onFriendMessage={playedWith.onFriendMessage} useFriendButton={useFriendButton} />
    )
  }

  it('reads that game\'s players, shows 3 then See all, and a row opens the player', async () => {
    mockPlayedWith.mockResolvedValue([row(1), row(2), row(3), row(4)])
    const view = render(<Recap attended />)
    await waitFor(() => expect(view.getAllByTestId('played-with-row')).toHaveLength(3))
    expect(mockPlayedWith).toHaveBeenCalledWith('e1')
    expect(view.getByTestId('played-with-recap')).toBeTruthy()
    expect(mockTrack).toHaveBeenCalledWith(ANALYTICS_EVENTS.playedWithShown, { surface: 'recap', count: 4 })
    fireEvent.press(view.getAllByTestId('played-with-row')[1])
    expect(mockPush).toHaveBeenCalledWith(routes.profileOf('u2'))
    fireEvent.press(view.getByTestId('played-with-see-all'))
    expect(view.getAllByTestId('played-with-row')).toHaveLength(4)
  })

  it('makes no read for a viewer who didn\'t play', () => {
    render(<Recap attended={false} />)
    expect(mockPlayedWith).not.toHaveBeenCalled()
  })
})
