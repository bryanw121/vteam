/** The tournament wizard (Dec 21 2026): errors at the field, Back a step at a time, and a question before work is lost. */
import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

const mockBack = jest.fn()
jest.mock('expo-router', () => ({
  useRouter: () => ({ canGoBack: () => true, back: mockBack, replace: jest.fn() }),
  useIsFocused: () => true,
  Stack: { Screen: () => null },
}))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'u1' }) }))
jest.mock('../components/LocationPickerField', () => ({ LocationPickerField: () => null }))
const mockRpc = jest.fn()
jest.mock('../lib/supabase', () => ({
  supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: mockClubs, error: null }) }) }) },
}))
let mockDays = 0
let mockClubs: { club_id: string; role: string; clubs: { id: string; name: string } }[] = []
jest.mock('../hooks/host/useHostRecent', () => ({ useHostRecent: () => ({ data: { venues: [] } }) }))
jest.mock('../components/DatePickerField', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    DatePickerField: ({ onChange, onClear }: { onChange: (d: Date) => void; onClear: () => void }) => <>
      <Text testID="set-deadline" onPress={() => onChange(new Date(Date.now() + mockDays * 86_400_000))}>set</Text>
      <Text testID="clear-deadline" onPress={onClear}>x</Text>
    </>,
  }
})
jest.mock('../components/host/WhenPickers', () => {
  const { Text } = jest.requireActual('react-native')
  const field = (answer: () => Date) => ({ value, onChange, testID }: { value: Date | null; onChange: (d: Date) => void; testID: string }) => <Text testID={testID} onPress={() => onChange(answer())}>{value ? 'set' : 'unset'}</Text>
  return { DayField: field(() => new Date(Date.now() + mockDays * 86_400_000)), TimeField: field(() => new Date(2000, 0, 1, 9, 30)) }
})
let mockWidth = 390
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: mockWidth, height: 844, scale: 1, fontScale: 1 }) }))

import { TournamentWizard } from '../components/tournament/create/TournamentWizard'
import { TOURNAMENT_FORM_ERRORS as E } from '../constants/tournamentFormErrors'
import { hasUnsavedForm } from '../lib/unsavedForm'
import { __resetQueryCache } from '../lib/query'
import { toCityWall } from '../utils/cityTime'

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }
const next = () => act(async () => { fireEvent.press(screen.getByTestId('tournament-wizard-continue')) })
const day = (days: number) => { mockDays = days; fireEvent.press(screen.getByTestId('tournament-day')) }
const time = () => fireEvent.press(screen.getByTestId('tournament-time'))
const name = () => fireEvent.changeText(screen.getByPlaceholderText('e.g. Summer Slam 2026'), 'Spring Fours')
const publish = () => act(async () => { fireEvent.press(screen.getByTestId('tournament-publish')) })
const step = (n: number) => expect(screen.getByText(new RegExp(`^Step ${n} of 2`))).toBeTruthy()
const open = async () => {
  render(<SafeAreaProvider initialMetrics={metrics}><TournamentWizard /></SafeAreaProvider>)
  await act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve() })
}

beforeEach(() => {
  mockClubs = []
  mockWidth = 390
  __resetQueryCache()
  mockBack.mockClear()
  mockRpc.mockReset().mockResolvedValue({ data: 't1', error: null })
})

it('Next names what is missing at each field, and moves on once it is fixed', async () => {
  await open()
  await next()
  expect(screen.getByTestId('tournament-title-error').props.children).toBe(E.title)
  expect(screen.getByTestId('tournament-start-error').props.children).toBe(E.startDate)
  name()
  expect(screen.queryByTestId('tournament-title-error')).toBeNull()
  day(30)
  // The time is never guessed.
  expect(screen.getByTestId('tournament-start-error').props.children).toBe(E.startTime)
  time()
  expect(screen.queryByTestId('tournament-start-error')).toBeNull()
  day(-3)
  expect(screen.getByTestId('tournament-start-error').props.children).toBe(E.past)
  day(30)
  await next()
  step(2)
})

it('step 1 alone can publish; a time picked before the day is kept for it', async () => {
  await open()
  name()
  time()
  expect(mockRpc).not.toHaveBeenCalled()
  day(30)
  await publish()
  const sent = mockRpc.mock.calls[0][1].p_tournament
  expect(sent).toMatchObject({ title: 'Spring Fours', status: 'published', max_teams: null, registration_deadline: null, club_ids: [] })
  expect(toCityWall(new Date(sent.start_date)).getHours()).toBe(9) // wall clock: the city's
})

it('a sign-up deadline after the start is named on its line, and stops Publish', async () => {
  await open()
  name(); day(30); time()
  await next()
  fireEvent.press(screen.getByTestId('tournament-line-closes'))
  mockDays = 60
  fireEvent.press(screen.getByTestId('set-deadline'))
  await publish()
  expect(mockRpc).not.toHaveBeenCalled()
  expect(screen.getByTestId('tournament-deadline-error').props.children).toBe(E.deadline)
  fireEvent.press(screen.getByTestId('clear-deadline'))
  await publish()
  expect(mockRpc).toHaveBeenCalledTimes(1)
})

it('Publish checks step 1 again and goes back to it with the problem', async () => {
  await open()
  name(); day(30); time()
  await next()
  // The start passes while step 2 is open.
  const now = Date.now()
  jest.spyOn(Date, 'now').mockReturnValue(now + 40 * 86_400_000)
  await publish()
  jest.restoreAllMocks()
  expect(mockRpc).not.toHaveBeenCalled()
  step(1)
})

it('"My clubs only" always has a club ticked: unticking the last shows Everyone again', async () => {
  mockClubs = [{ club_id: 'c1', role: 'owner', clubs: { id: 'c1', name: 'Eastside' } }, { club_id: 'c2', role: 'member', clubs: { id: 'c2', name: 'Westside' } }]
  await open()
  fireEvent.press(screen.getByTestId('tournament-who-clubs'))
  const options = () => screen.getAllByTestId('tournament-club-option')
  expect(options()).toHaveLength(2)
  fireEvent.press(options()[0])
  fireEvent.press(options()[1])
  expect(screen.queryAllByTestId('tournament-club-option')).toHaveLength(0)
  expect(screen.getByTestId('tournament-who-everyone').props.accessibilityState.checked).toBe(true)
})

it('a wide window shows both steps at once, with one way to publish', async () => {
  mockWidth = 1280
  await open()
  expect(screen.getByTestId('tournament-day')).toBeTruthy()
  expect(screen.getByTestId('tournament-line-format')).toBeTruthy()
  expect(screen.queryByTestId('tournament-wizard-continue')).toBeNull()
  expect(screen.getAllByTestId('tournament-publish')).toHaveLength(1)
})

it('Back goes one step back, then asks before dropping a changed draft', async () => {
  await open()
  expect(hasUnsavedForm()).toBe(false)
  name(); day(30); time()
  expect(hasUnsavedForm()).toBe(true)
  await next()
  fireEvent.press(screen.getByTestId('screen-header-back'))
  step(1)
  expect(mockBack).not.toHaveBeenCalled()
  fireEvent.press(screen.getByTestId('screen-header-back'))
  expect(screen.getByText('Discard this tournament?')).toBeTruthy()
  fireEvent.press(screen.getByTestId('tournament-discard-cancel'))
  expect(mockBack).not.toHaveBeenCalled()
  fireEvent.press(screen.getByTestId('screen-header-back'))
  fireEvent.press(screen.getByTestId('tournament-discard-confirm'))
  expect(mockBack).toHaveBeenCalledTimes(1)
})

it('Back leaves an untouched form at once', async () => {
  await open()
  fireEvent.press(screen.getByTestId('screen-header-back'))
  expect(mockBack).toHaveBeenCalledTimes(1)
})
