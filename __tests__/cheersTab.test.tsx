import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { CheersTab } from '../components/event/CheersTab'
import type { PendingCheer, Profile } from '../types'

/**
 * Cheers picks only send from the first cheers screen. On Dec 11 2026 a player
 * picked people for a cheer and had no way to tell they weren't sent yet: the
 * picker showed no send or way-back action. These pin the rule: whenever picks
 * are waiting, every cheers screen offers the next step toward sending them.
 */

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }))

const profile = (id: string, first: string) =>
  ({ id, username: id, first_name: first, last_name: 'Test', avatar_url: null }) as unknown as Profile

function renderCheers(opts: { selected: string | null; pending: PendingCheer[] }) {
  const setSelectedCheerType = jest.fn()
  render(
    <CheersTab
      cheers={{
        cheersLoading: false,
        selectedCheerType: opts.selected,
        setSelectedCheerType,
        myCheersGiven: [],
        pendingCheers: opts.pending,
        cheersSent: false,
        cheerSubmitError: null,
        submittingCheers: false,
        submitCheers: jest.fn(),
        resetCheers: jest.fn(),
        toggleCheer: jest.fn(),
      } as never}
      isEventOver
      isAttending
      isOwner={false}
      data={{
        userId: 'me', refreshing: false, refresh: jest.fn(),
        roster: { attendees: [profile('me', 'Me'), profile('amy', 'Amy'), profile('bo', 'Bo')] },
      } as never}
      teams={{ hasTeams: false, assignments: {}, numTeams: 2 }}
      isMobileWeb={false}
      bottomInset={0}
    />,
  )
  return { setSelectedCheerType }
}

const picks = (n: number): PendingCheer[] =>
  Array.from({ length: n }, (_, i) => ({ receiverId: i ? 'bo' : 'amy', cheerType: 'spike' }) as PendingCheer)

describe('CheersTab: picks are never left unsent without a next step', () => {
  it('the people picker says how many are waiting and leads back to the cheers screen', () => {
    const { setSelectedCheerType } = renderCheers({ selected: 'spike', pending: picks(2) })
    expect(screen.getByTestId('cheers-unsent-bar')).toBeTruthy()
    expect(screen.getByText('2 cheers not sent yet')).toBeTruthy()
    fireEvent.press(screen.getByTestId('cheers-back'))
    expect(setSelectedCheerType).toHaveBeenCalledWith(null)
  })

  it('one pick reads in the singular', () => {
    renderCheers({ selected: 'spike', pending: picks(1) })
    expect(screen.getByText('1 cheer not sent yet')).toBeTruthy()
  })

  it('with nothing picked the bar stays hidden', () => {
    renderCheers({ selected: 'spike', pending: [] })
    expect(screen.queryByTestId('cheers-unsent-bar')).toBeNull()
  })

  it('the cheers screen offers Submit whenever picks are waiting', () => {
    renderCheers({ selected: null, pending: picks(2) })
    expect(screen.getByTestId('cheers-submit')).toBeTruthy()
  })
})
