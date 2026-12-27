/**
 * What the +1 / team spot player picker does (refactor 11/12 part 3e, characterization): it lists
 * the viewer's friends first, searches the rest after 2 characters and 250 ms (8 results, the
 * game's players left out), says when nothing matches, quietly shows nothing when a search fails,
 * disables its rows while a pick saves and hands the picked player back. The real friends hook
 * runs over a mocked api, so moving the picker's data out of it can't change any of this.
 */
import React from 'react'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import { PLUS_ONE_COPY } from '../constants/payCopy'
import type { FriendsData, PickerPlayer, ProfileBrief } from '../types'

const mockFetchFriends = jest.fn()
const mockSearch = jest.fn()

jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'me', isGuest: false }) }))
jest.mock('../hooks/useNeedsConnection', () => ({ useNeedsConnection: () => false }))
jest.mock('../hooks/friends/api', () => ({
  fetchFriends: (id: string) => mockFetchFriends(id),
  runFriendAction: jest.fn(),
  fetchPlayedWith: () => Promise.resolve([]),
}))
jest.mock('../lib/memberSearch', () => ({ searchMembers: (...a: unknown[]) => mockSearch(...a) }))

import { PlayerPicker } from '../components/event/PlayerPicker'
import { usePlayerPicker } from '../hooks/usePlayerPicker'
import { __resetQueryCache } from '../lib/query'

const brief = (id: string, first: string): ProfileBrief =>
  ({ id, first_name: first, last_name: 'Test', username: first.toLowerCase(), avatar_url: null, selected_border: null } as unknown as ProfileBrief)

const FRIENDS: FriendsData = {
  friends: [
    { friend_id: 'u5', is_best_friend: true, created_at: '2026-11-01T00:00:00Z', profile: brief('u5', 'Bea') },
    { friend_id: 'u6', is_best_friend: false, created_at: '2026-11-01T00:00:00Z', profile: brief('u6', 'Cal') },
  ],
  incoming: [],
  outgoing: [],
} as unknown as FriendsData

const found = (id: string, first: string): PickerPlayer =>
  ({ id, first_name: first, last_name: 'Smith', username: first.toLowerCase(), avatar_url: null })

/** The picker as `AddGuestDialog` and `TeamPassCard` draw it. */
function Picker(props: { exclude: string[]; onPick: (p: PickerPlayer) => void; busy?: boolean }) {
  return <PlayerPicker {...props} usePlayerPicker={usePlayerPicker} />
}

beforeEach(() => {
  jest.useRealTimers()
  __resetQueryCache()
  mockFetchFriends.mockReset().mockResolvedValue(FRIENDS)
  mockSearch.mockReset().mockResolvedValue([])
})

describe('PlayerPicker', () => {
  it('lists my friends, minus anyone already in the game, and reads my friends once', async () => {
    const { findByTestId, queryByTestId, getByText } = render(<Picker exclude={['me', 'u6']} onPick={jest.fn()} />)
    await findByTestId('player-pick-u5')
    expect(queryByTestId('player-pick-u6')).toBeNull()
    expect(getByText(`@bea · ${PLUS_ONE_COPY.friends}`)).toBeTruthy()
    expect(getByText(PLUS_ONE_COPY.onVteam)).toBeTruthy()
    expect(getByText(PLUS_ONE_COPY.onVteamNote)).toBeTruthy()
    expect(mockFetchFriends).toHaveBeenCalledTimes(1)
    expect(mockFetchFriends).toHaveBeenCalledWith('me')
    expect(mockSearch).not.toHaveBeenCalled()
  })

  it('narrows friends as I type and searches nobody under 2 characters', async () => {
    jest.useFakeTimers()
    const { findByTestId, getByTestId, queryByTestId } = render(<Picker exclude={['me']} onPick={jest.fn()} />)
    await findByTestId('player-pick-u6')
    fireEvent.changeText(getByTestId('player-picker-search'), 'c')
    await act(async () => { jest.advanceTimersByTime(1000) })
    expect(mockSearch).not.toHaveBeenCalled()
    expect(queryByTestId('player-pick-u5')).toBeNull()
    expect(getByTestId('player-pick-u6')).toBeTruthy()
  })

  it('searches after 250 ms with 8 results and the game left out, friends first', async () => {
    jest.useFakeTimers()
    mockSearch.mockResolvedValue([found('s1', 'Bean'), found('u5', 'Bea')])
    const exclude = ['me', 'u9']
    const { findByTestId, getByTestId, toJSON } = render(<Picker exclude={exclude} onPick={jest.fn()} />)
    await findByTestId('player-pick-u5')
    fireEvent.changeText(getByTestId('player-picker-search'), 'bea')
    await act(async () => { jest.advanceTimersByTime(249) })
    expect(mockSearch).not.toHaveBeenCalled()
    await act(async () => { jest.advanceTimersByTime(1) })
    expect(mockSearch).toHaveBeenCalledTimes(1)
    expect(mockSearch).toHaveBeenCalledWith('bea', { limit: 8, exclude })
    await findByTestId('player-pick-s1')
    const ids = JSON.stringify(toJSON()).match(/player-pick-[a-z0-9]+/g)
    expect(ids).toEqual(['player-pick-u5', 'player-pick-s1'])
    expect(getByTestId('player-pick-s1')).toBeTruthy()
  })

  it('only the last of quick typing searches', async () => {
    jest.useFakeTimers()
    const { findByTestId, getByTestId } = render(<Picker exclude={['me']} onPick={jest.fn()} />)
    await findByTestId('player-pick-u5')
    fireEvent.changeText(getByTestId('player-picker-search'), 'ja')
    await act(async () => { jest.advanceTimersByTime(100) })
    fireEvent.changeText(getByTestId('player-picker-search'), 'jam')
    await act(async () => { jest.advanceTimersByTime(300) })
    expect(mockSearch).toHaveBeenCalledTimes(1)
    expect(mockSearch.mock.calls[0][0]).toBe('jam')
  })

  it('says no one was found when nothing matches, and the same when the search fails', async () => {
    jest.useFakeTimers()
    mockSearch.mockRejectedValueOnce(new Error('offline'))
    const { findByTestId, getByTestId, findByText, queryByTestId } = render(<Picker exclude={['me']} onPick={jest.fn()} />)
    await findByTestId('player-pick-u5')
    fireEvent.changeText(getByTestId('player-picker-search'), 'zed')
    await act(async () => { jest.advanceTimersByTime(300) })
    expect(await findByText(PLUS_ONE_COPY.noResults)).toBeTruthy()
    expect(queryByTestId('player-pick-u5')).toBeNull()
    fireEvent.changeText(getByTestId('player-picker-search'), 'zedd')
    await act(async () => { jest.advanceTimersByTime(300) })
    expect(await findByText(PLUS_ONE_COPY.noResults)).toBeTruthy()
    expect(mockSearch).toHaveBeenCalledTimes(2)
  })

  it('hands back the picked player, and its rows do nothing while a pick saves', async () => {
    const onPick = jest.fn()
    const { findByTestId, rerender, getByTestId } = render(<Picker exclude={['me']} onPick={onPick} />)
    fireEvent.press(await findByTestId('player-pick-u5'))
    expect(onPick).toHaveBeenCalledWith({ id: 'u5', username: 'bea', first_name: 'Bea', last_name: 'Test', avatar_url: null, friend: true })
    expect(getByTestId('player-pick-u5').props.accessibilityLabel).toBe(`${PLUS_ONE_COPY.addPlayer} Bea Test`)
    rerender(<Picker exclude={['me']} onPick={onPick} busy />)
    fireEvent.press(getByTestId('player-pick-u5'))
    await waitFor(() => expect(onPick).toHaveBeenCalledTimes(1))
  })
})
