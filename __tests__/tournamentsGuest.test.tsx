/**
 * Tournaments for a guest (#784): the tournaments come first, like Leagues, Sign in sits in the
 * header like Events and Clubs, and one line at the end says what signing in adds. Before, a
 * "Sign in to see tournaments" block sat above tournaments the guest could already see (the first
 * card at y 407 on a phone; Leagues 227).
 */
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'

let mockGuest = true
let mockPrograms: { tournaments: { id: string }[]; elsewhere: { id: string }[] } | null = { tournaments: [{ id: 't1' }], elsewhere: [] }
const mockRequireSignIn = jest.fn()

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }), Stack: { Screen: () => null } }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: mockGuest ? null : 'me', isGuest: mockGuest, loading: false }) }))
jest.mock('../hooks/useRequireSignIn', () => ({ useRequireSignIn: () => mockRequireSignIn, useGoToSignIn: () => jest.fn() }))
jest.mock('../hooks/useTournamentList', () => ({ useTournamentList: () => ({ data: [], isLoading: false, error: null, refetch: jest.fn() }) }))
jest.mock('../hooks/useExternalPrograms', () => ({ useExternalPrograms: () => ({ data: mockPrograms, isLoading: false, error: null, refetch: jest.fn() }) }))
jest.mock('../hooks/useProgramSheet', () => ({ useProgramSheet: () => ({ openProgram: jest.fn(), sheet: null }) }))
jest.mock('../hooks/useFeedCity', () => ({ useFeedRegion: () => 'austin' }))
jest.mock('../hooks/useFreeAgents', () => ({ useFreeAgentCounts: () => null }))
jest.mock('../hooks/useUrlParam', () => ({ useUrlParam: (_: string, codec: { parse: (raw: string | undefined) => unknown }) => [codec.parse(undefined), jest.fn(), false] }))
jest.mock('../components/ShareLinkButton', () => ({ ShareLinkButton: () => null }))
jest.mock('../components/programs/ProgramHostChips', () => ({ ProgramHostChips: () => null }))
jest.mock('../components/programs/ProgramSection', () => {
  const { Text } = jest.requireActual('react-native')
  return { ProgramSection: ({ programs, testID }: { programs: unknown[]; testID: string }) => (programs.length ? <Text testID={testID}>{programs.length} tournaments</Text> : null) }
})
import TournamentsScreen from '../app/(app)/tournaments'

beforeEach(() => { mockGuest = true; mockPrograms = { tournaments: [{ id: 't1' }], elsewhere: [] }; mockRequireSignIn.mockClear() })

/** Index of a node among everything drawn, in order. */
function order(): string[] {
  const ids: string[] = []
  const walk = (n: ReturnType<typeof screen.toJSON>) => {
    if (!n || typeof n === 'string') return
    if (Array.isArray(n)) { n.forEach(walk); return }
    if (n.props?.testID) ids.push(n.props.testID)
    ;(n.children ?? []).forEach(c => walk(c as never))
  }
  walk(screen.toJSON())
  return ids
}

it('a guest sees the tournaments before the sign-in line, and no sign-in block above them', () => {
  render(<TournamentsScreen />)
  expect(screen.queryByText(/Sign in to see tournaments/)).toBeNull()
  const ids = order()
  expect(ids.indexOf('tournaments-around')).toBeGreaterThanOrEqual(0)
  expect(ids.indexOf('tournaments-around')).toBeLessThan(ids.indexOf('tournaments-guest-sign-in'))
})

it('a guest on a phone gets Sign in in the header, and the line signs in', () => {
  render(<TournamentsScreen />)
  expect(screen.getByTestId('header-sign-in')).toBeTruthy()
  fireEvent.press(screen.getByTestId('tournaments-guest-sign-in'))
  expect(mockRequireSignIn).toHaveBeenCalledTimes(1)
})

it('with no open tournaments, a guest gets the empty state and still the sign-in line', () => {
  mockPrograms = { tournaments: [], elsewhere: [] }
  render(<TournamentsScreen />)
  expect(screen.getByText('No upcoming tournaments')).toBeTruthy()
  expect(screen.getByTestId('tournaments-guest-sign-in')).toBeTruthy()
})

it('signed in: no sign-in line and no header Sign in', () => {
  mockGuest = false
  render(<TournamentsScreen />)
  expect(screen.queryByTestId('tournaments-guest-sign-in')).toBeNull()
  expect(screen.queryByTestId('header-sign-in')).toBeNull()
})
