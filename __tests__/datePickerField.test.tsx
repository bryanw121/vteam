/** The iPhone date field (Android's is android/datePicker.test.tsx): an unset date said today, as if it were chosen (Dec 21 2026). */
import React, { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'

jest.mock('@react-native-community/datetimepicker', () => {
  const { Text } = jest.requireActual('react-native')
  return { __esModule: true, default: ({ mode }: { mode: string }) => <Text testID={`native-${mode}`}>{mode}</Text> }
})
import { DatePickerField } from '../components/DatePickerField'
import { dateInputValue, earliestPick, nextFullHour } from '../utils/datePicker'
import { withDayAndTime } from '../utils/datePickerAndroid'
import { setCityTimeZone } from '../utils/cityTime'

function Field({ optional = false }) {
  const [value, setValue] = useState<Date | null>(null)
  return <DatePickerField value={value} onChange={setValue} onClear={optional ? () => setValue(null) : undefined} placeholder="Optional" />
}

it('unset looks unset until tapped, and an optional date can be cleared', () => {
  render(<Field optional />)
  expect(screen.getByText('Optional')).toBeTruthy()
  expect(screen.queryByTestId('native-date')).toBeNull()
  fireEvent.press(screen.getByTestId('date-picker-set'))
  expect(screen.getByTestId('native-date')).toBeTruthy()
  expect(screen.getByTestId('native-time')).toBeTruthy()
  fireEvent.press(screen.getByTestId('date-picker-clear'))
  expect(screen.getByText('Optional')).toBeTruthy()
})

it('a required date offers no Clear', () => {
  render(<Field />)
  fireEvent.press(screen.getByTestId('date-picker-set'))
  expect(screen.queryByTestId('date-picker-clear')).toBeNull()
})

describe('utils/datePicker', () => {
  afterEach(() => setCityTimeZone(null))

  it('starts from the next full hour, and "today" is the city\'s', () => {
    // 11:30 PM Dec 21 in Austin, already Dec 22 in London.
    const now = new Date('2026-12-22T05:30:00Z')
    expect(dateInputValue(earliestPick(null, now))).toBe('2026-12-21')
    expect(nextFullHour(now)).toEqual(new Date(2026, 11, 22, 1, 0))
    setCityTimeZone('Europe/London')
    expect(dateInputValue(earliestPick(null, now))).toBe('2026-12-22')
  })

  it('never puts the earliest day after the saved one (an old game being edited)', () => {
    const old = new Date(2020, 0, 1, 19, 0)
    expect(earliestPick(old)).toBe(old)
  })

  it('keeps minutes in fives', () => {
    expect(withDayAndTime(new Date(2027, 0, 9), new Date(2020, 0, 1, 18, 33))).toEqual(new Date(2027, 0, 9, 18, 35))
  })
})
