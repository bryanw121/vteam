/**
 * Android's date field (Dec 21 2026). The library's `<DateTimePicker>` draws nothing on Android and
 * opens a dialog on every render with a new onChange: New game asked for a date and a time on
 * arrival, again on each letter typed, and again after each answer (42 in a row). The library's own
 * Android code runs here; only its native modules are stand-ins that record what they are asked.
 */
import React, { useState } from 'react'
import { Platform } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

type Ask = { name: string; value: number; answer: (a: { action: string; timestamp?: number }) => void }
const mockAsks: Ask[] = []
jest.mock('react-native/Libraries/TurboModule/TurboModuleRegistry', () => {
  const real = jest.requireActual('react-native/Libraries/TurboModule/TurboModuleRegistry')
  const fake = (name: string) => ({
    open: (o: { value: number }) => new Promise(resolve => { mockAsks.push({ name, value: o.value, answer: a => resolve({ utcOffset: 0, ...a }) }) }),
    dismiss: async () => true,
  })
  const pick = (name: string) => (/^RNC(Material)?(Date|Time)Picker$/.test(name) ? fake(name) : null)
  return { ...real, get: (n: string) => pick(n) ?? real.get(n), getEnforcing: (n: string) => pick(n) ?? real.getEnforcing(n) }
})
jest.mock('../../components/LocationPickerField', () => ({ LocationPickerField: () => null }))
jest.mock('../../lib/supabase', () => ({ supabase: { from: jest.fn() } }))

import { DatePickerField } from '../../components/DatePickerField'
import { WhenSection } from '../../components/host/WhenSection'
import { RepeatSection } from '../../components/host/RepeatSection'
import { BasicsStep } from '../../components/tournament/create/BasicsStep'
import { emptyForm } from '../../utils/hostForm'
import { newTournamentDraft } from '../../utils/tournamentDraft'

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, left: 0, right: 0, bottom: 24 } }
const wrap = (el: React.ReactElement) => <SafeAreaProvider initialMetrics={metrics}>{el}</SafeAreaProvider>
const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve() })
const SEVEN_PM = new Date(2027, 0, 9, 19, 0)

function Field({ start = SEVEN_PM as Date | null, onChange = () => {}, clearable = false }) {
  const [value, setValue] = useState<Date | null>(start)
  return <DatePickerField value={value} onChange={d => { setValue(d); (onChange as (d: Date) => void)(d) }} onClear={clearable ? () => setValue(null) : undefined} placeholder="Optional" />
}

beforeEach(() => { mockAsks.length = 0 })

it('this suite runs the Android files', () => expect(Platform.OS).toBe('android'))

it('opens no dialog by itself on any form, however often it renders', async () => {
  const form = (title: string) => wrap(<WhenSection form={{ ...emptyForm(), title }} setField={() => {}} onChangeDate={() => {}} />)
  const r = render(form(''))
  for (const t of ['O', 'Op', 'Ope']) r.rerender(form(t))
  const draft = newTournamentDraft()
  const step = (title: string) => wrap(<BasicsStep draft={{ ...draft, title }} update={() => {}} userId={null} recentVenues={[]} clubs={[]} clubsLoading={false} clubsError={false} onRetryClubs={() => {}} />)
  const s = render(step(''))
  s.rerender(step('S'))
  render(wrap(<RepeatSection recurrence={{ enabled: true, days: [], cadence: 'weekly', endDate: SEVEN_PM }} onChange={() => {}} eventCount={5} />))
  await flush()
  expect(mockAsks).toEqual([])
})

it('shows the chosen day, with its weekday, and the time', () => {
  render(<Field />)
  expect(screen.getByText('Sat, Jan 9, 2027')).toBeTruthy()
  expect(screen.getByText('7:00 PM')).toBeTruthy()
})

it('a new day keeps the time, and a new time keeps the day', async () => {
  const onChange = jest.fn()
  render(<Field onChange={onChange} />)
  fireEvent.press(screen.getByTestId('date-picker-date'))
  await flush()
  expect(mockAsks.map(a => a.name)).toEqual(['RNCDatePicker'])
  await act(async () => { mockAsks[0].answer({ action: 'dateSetAction', timestamp: new Date(2027, 0, 16, 3, 33).getTime() }) })
  expect(onChange).toHaveBeenLastCalledWith(new Date(2027, 0, 16, 19, 0))
  fireEvent.press(screen.getByTestId('date-picker-time'))
  await flush()
  await act(async () => { mockAsks[1].answer({ action: 'timeSetAction', timestamp: new Date(2027, 0, 16, 18, 30).getTime() }) })
  expect(onChange).toHaveBeenLastCalledWith(new Date(2027, 0, 16, 18, 30))
  expect(mockAsks).toHaveLength(2)
})

it('dismissing changes nothing and asks nothing more', async () => {
  const onChange = jest.fn()
  render(<Field start={null} onChange={onChange} />)
  fireEvent.press(screen.getByTestId('date-picker-date'))
  await flush()
  await act(async () => { mockAsks[0].answer({ action: 'dismissedAction' }) })
  expect(onChange).not.toHaveBeenCalled()
  expect(mockAsks).toHaveLength(1)
  expect(screen.getByText('Optional')).toBeTruthy()
})

it('an unset date shows as unset, and a set optional one can be cleared', async () => {
  render(<Field start={null} clearable />)
  expect(screen.queryByTestId('date-picker-time')).toBeNull()
  expect(screen.queryByTestId('date-picker-clear')).toBeNull()
  fireEvent.press(screen.getByTestId('date-picker-date'))
  await flush()
  await act(async () => { mockAsks[0].answer({ action: 'dateSetAction', timestamp: SEVEN_PM.getTime() }) })
  expect(screen.getByText('Sat, Jan 9, 2027')).toBeTruthy()
  fireEvent.press(screen.getByTestId('date-picker-clear'))
  expect(screen.getByText('Optional')).toBeTruthy()
})

it('Repeat asks for a day only', () => {
  render(wrap(<RepeatSection recurrence={{ enabled: true, days: [], cadence: 'weekly', endDate: SEVEN_PM }} onChange={() => {}} eventCount={5} />))
  expect(screen.getByTestId('date-picker-date')).toBeTruthy()
  expect(screen.queryByTestId('date-picker-time')).toBeNull()
})

it('the game form’s calendar and time open one dialog each, when tapped', async () => {
  const onChangeDate = jest.fn()
  render(wrap(<WhenSection form={{ ...emptyForm(), date: SEVEN_PM }} setField={() => {}} onChangeDate={onChangeDate} />))
  fireEvent.press(screen.getByTestId('host-day-other'))
  await flush()
  await act(async () => { mockAsks[0].answer({ action: 'dateSetAction', timestamp: new Date(2027, 0, 16, 3, 33).getTime() }) })
  expect(onChangeDate).toHaveBeenLastCalledWith(new Date(2027, 0, 16, 19, 0))
  fireEvent.press(screen.getByTestId('host-time'))
  await flush()
  await act(async () => { mockAsks[1].answer({ action: 'timeSetAction', timestamp: new Date(2027, 0, 9, 18, 30).getTime() }) })
  expect(onChangeDate).toHaveBeenLastCalledWith(new Date(2027, 0, 9, 18, 30))
  expect(mockAsks.map(a => a.name)).toEqual(['RNCDatePicker', 'RNCTimePicker'])
})
