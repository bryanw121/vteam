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
  supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }) },
}))
let mockDays = 0
jest.mock('../components/DatePickerField', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    DatePickerField: ({ placeholder, onChange, onClear, value }: { placeholder: string; onChange: (d: Date) => void; onClear?: () => void; value: Date | null }) => <>
      <Text testID={`set-${placeholder}`} onPress={() => onChange(new Date(Date.now() + mockDays * 86_400_000))}>{value ? 'set' : 'unset'}</Text>
      {onClear ? <Text testID="clear-deadline" onPress={onClear}>x</Text> : null}
    </>,
  }
})

import { TournamentWizard } from '../components/tournament/create/TournamentWizard'
import { TOURNAMENT_FORM_ERRORS as E } from '../constants/tournamentFormErrors'
import { hasUnsavedForm } from '../lib/unsavedForm'

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }
const next = () => act(async () => { fireEvent.press(screen.getByTestId('tournament-wizard-continue')) })
const pick = (which: 'Pick a date' | 'Optional', days: number) => { mockDays = days; fireEvent.press(screen.getByTestId(`set-${which}`)) }
const step = (n: number) => expect(screen.getByText(new RegExp(`^Step ${n} of 5`))).toBeTruthy()

beforeEach(async () => {
  mockBack.mockClear()
  mockRpc.mockReset().mockResolvedValue({ data: 't1', error: null })
  render(<SafeAreaProvider initialMetrics={metrics}><TournamentWizard /></SafeAreaProvider>)
  await act(async () => { await Promise.resolve() })
})

it('Continue names what is missing at each field, and moves on once it is fixed', async () => {
  await next()
  expect(screen.getByTestId('tournament-title-error').props.children).toBe(E.title)
  expect(screen.getByTestId('tournament-start-error').props.children).toBe(E.startDate)
  fireEvent.changeText(screen.getByPlaceholderText('e.g. Summer Slam 2026'), 'Spring Fours')
  expect(screen.queryByTestId('tournament-title-error')).toBeNull()
  pick('Pick a date', -3)
  expect(screen.getByTestId('tournament-start-error').props.children).toBe(E.past)
  pick('Pick a date', 30)
  pick('Optional', 60)
  await next()
  expect(screen.getByTestId('tournament-deadline-error').props.children).toBe(E.deadline)
  step(1)
  fireEvent.press(screen.getByTestId('clear-deadline'))
  await next()
  step(2)
})

it('Publish checks every step again and goes to the one with the problem', async () => {
  fireEvent.changeText(screen.getByPlaceholderText('e.g. Summer Slam 2026'), 'Spring Fours')
  pick('Pick a date', 30)
  for (let i = 0; i < 4; i++) await next()
  // The start passes while the preview is open.
  const now = Date.now()
  jest.spyOn(Date, 'now').mockReturnValue(now + 40 * 86_400_000)
  await act(async () => { fireEvent.press(screen.getByTestId('tournament-publish')) })
  jest.restoreAllMocks()
  expect(mockRpc).not.toHaveBeenCalled()
  step(1)
})

it('Back goes one step back, then asks before dropping a changed draft', async () => {
  expect(hasUnsavedForm()).toBe(false)
  fireEvent.changeText(screen.getByPlaceholderText('e.g. Summer Slam 2026'), 'Spring Fours')
  pick('Pick a date', 30)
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

it('Back leaves an untouched wizard at once', () => {
  fireEvent.press(screen.getByTestId('screen-header-back'))
  expect(mockBack).toHaveBeenCalledTimes(1)
})
