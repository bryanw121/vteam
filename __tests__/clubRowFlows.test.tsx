/**
 * What a row on the Clubs tab does (refactor 11/12 part 3g, characterization): its name, size,
 * city and Owner line; Joined for a member; Join for everyone else. A guest's Join asks them to
 * sign in and writes nothing; a signed-in Join writes the membership once, without opening the
 * club, flips the row in the list at once, and shows a spinner while it saves; offline, Join is
 * disabled; and each row keeps its own pending state, so joining two clubs in a row never drops
 * the second tap (#305). The real membership hook runs over a mocked api, so moving the row's
 * data out of it can't change any of this.
 */
import React from 'react'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import type { ClubListItem } from '../types'

const mockSignIn = jest.fn()
const mockWrite = jest.fn()
let mockUserId: string | null = 'me'
let mockOffline = false

jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: mockUserId, isGuest: !mockUserId }) }))
jest.mock('../hooks/useRequireSignIn', () => ({ useRequireSignIn: () => () => { mockSignIn(); return false } }))
jest.mock('../hooks/useNeedsConnection', () => ({ useNeedsConnection: () => mockOffline }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../hooks/club/api', () => ({
  ...jest.requireActual('../hooks/club/api'),
  writeMembership: (...a: unknown[]) => mockWrite(...a),
}))

import { ClubRow } from '../components/club/ClubListParts'
import { useClubRow } from '../hooks/club/useClubRow'
import { __resetQueryCache, getQueryData, queryKey, setQueryData } from '../lib/query'

const club = (id: string, name: string, members: number): ClubListItem => ({
  id, name, description: null, avatar_url: null, cover_url: null, colors: null, color_layout: null,
  major_cities: { id: 'atx', display_name: 'Austin' }, club_members: [{ count: members }], my_membership: [],
} as unknown as ClubListItem)

const A = club('c1', 'Sand Sharks', 1)
const B = club('c2', 'Net Ninjas', 12)
const LIST = queryKey('clubs', 'me')

/** Rows as the Clubs tab draws them (`app/(app)/(tabs)/(main)/clubs.tsx`). */
function Rows({ clubs, onOpen, member = false, owner = false }: { clubs: ClubListItem[]; onOpen?: (id: string) => void; member?: boolean; owner?: boolean }) {
  return (
    <>
      {clubs.map(c => (
        <ClubRow key={c.id} club={c} userId={mockUserId} listKey={LIST} isMember={member} isOwner={owner} onPress={() => onOpen?.(c.id)} useClubRow={useClubRow} />
      ))}
    </>
  )
}

beforeEach(() => {
  __resetQueryCache()
  mockUserId = 'me'
  mockOffline = false
  ;[mockSignIn, mockWrite].forEach(m => m.mockReset())
  mockWrite.mockResolvedValue(undefined)
  setQueryData<ClubListItem[]>(LIST, [A, B])
})

describe('a club row on the Clubs tab', () => {
  it('shows the name, the size, the city and Owner', () => {
    const view = render(<Rows clubs={[A, B]} owner />)
    expect(view.getByText('Sand Sharks')).toBeTruthy()
    expect(view.getByText('1 member · Austin · Owner')).toBeTruthy()
    expect(view.getByText('12 members · Austin · Owner')).toBeTruthy()
  })

  it('shows Joined for a member, with no Join button', () => {
    const view = render(<Rows clubs={[A]} member />)
    expect(view.getByText('Joined')).toBeTruthy()
    expect(view.queryByLabelText('Join Sand Sharks')).toBeNull()
  })

  it('asks a guest to sign in and writes nothing', async () => {
    mockUserId = null
    const onOpen = jest.fn()
    const view = render(<Rows clubs={[A]} onOpen={onOpen} />)
    await act(async () => { fireEvent.press(view.getByLabelText('Join Sand Sharks'), { stopPropagation: () => {} }) })
    expect(mockSignIn).toHaveBeenCalledTimes(1)
    expect(mockWrite).not.toHaveBeenCalled()
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('joins once from the row, without opening the club, and flips the row in the list at once', async () => {
    let finish: () => void = () => {}
    mockWrite.mockImplementation(() => new Promise<void>(r => { finish = r }))
    const onOpen = jest.fn()
    const view = render(<Rows clubs={[A]} onOpen={onOpen} />)
    await act(async () => { fireEvent.press(view.getByLabelText('Join Sand Sharks'), { stopPropagation: () => {} }) })
    expect(mockWrite).toHaveBeenCalledWith('c1', 'me', 'join')
    expect(onOpen).not.toHaveBeenCalled()
    const row = getQueryData<ClubListItem[]>(LIST)?.find(c => c.id === 'c1')
    expect((row?.my_membership ?? []).some(m => m.user_id === 'me')).toBe(true)
    // Saving: the label gives way to a spinner and a second tap writes nothing more.
    expect(view.queryByText('Join')).toBeNull()
    await act(async () => { fireEvent.press(view.getByLabelText('Join Sand Sharks'), { stopPropagation: () => {} }) })
    expect(mockWrite).toHaveBeenCalledTimes(1)
    await act(async () => { finish() })
    await waitFor(() => expect(view.getByText('Join')).toBeTruthy())
  })

  it('keeps each row waiting on its own join', async () => {
    mockWrite.mockImplementation(() => new Promise<void>(() => {}))
    const view = render(<Rows clubs={[A, B]} />)
    await act(async () => { fireEvent.press(view.getByLabelText('Join Sand Sharks'), { stopPropagation: () => {} }) })
    expect(view.getAllByText('Join')).toHaveLength(1)
    await act(async () => { fireEvent.press(view.getByLabelText('Join Net Ninjas'), { stopPropagation: () => {} }) })
    expect(mockWrite).toHaveBeenCalledTimes(2)
    expect(mockWrite).toHaveBeenLastCalledWith('c2', 'me', 'join')
  })

  it('disables Join offline', async () => {
    mockOffline = true
    const view = render(<Rows clubs={[A]} />)
    const join = view.getByLabelText('Join Sand Sharks')
    expect(join.props.accessibilityState?.disabled ?? join.props.disabled).toBe(true)
    await act(async () => { fireEvent.press(join, { stopPropagation: () => {} }) })
    expect(mockWrite).not.toHaveBeenCalled()
  })

  it('opens the club from the row', () => {
    const onOpen = jest.fn()
    const view = render(<Rows clubs={[A]} onOpen={onOpen} />)
    fireEvent.press(view.getByLabelText('Sand Sharks'))
    expect(onOpen).toHaveBeenCalledWith('c1')
  })
})
