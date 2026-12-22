/** A club poll's times are the city's clock, like a game's (Dec 21 2026): the picker hands back a city-wall Date, so an owner away from home still offers 7:00 PM at the court. */
import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

const mockCreate = jest.fn(async (_: unknown) => 'poll')
jest.mock('../hooks/useClubPollActions', () => ({ useClubPollActions: () => ({ createPoll: mockCreate, creating: false }) }))
jest.mock('../components/DatePickerField', () => {
  const { Text } = jest.requireActual('react-native')
  return { DatePickerField: ({ onChange }: { onChange: (d: Date) => void }) => <Text testID="pick" onPress={() => onChange(new Date(2099, 0, 9, 19, 0))}>pick</Text> }
})
import { PollComposerSheet } from '../components/club/PollComposerSheet'
import { fromCityWall, setCityTimeZone } from '../utils/cityTime'

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }
afterEach(() => { setCityTimeZone(null); mockCreate.mockClear() })

it.each(['America/Chicago', 'America/Los_Angeles', 'Europe/London'])('7:00 PM picked for a club in %s is 7:00 PM there', async zone => {
  setCityTimeZone(zone)
  render(<SafeAreaProvider initialMetrics={metrics}><PollComposerSheet visible clubId="c" onClose={() => {}} onCreated={() => {}} /></SafeAreaProvider>)
  fireEvent.changeText(screen.getByTestId('poll-question'), 'Which night?')
  for (const p of screen.getAllByTestId('pick')) fireEvent.press(p)
  await act(async () => { fireEvent.press(screen.getByTestId('poll-submit')) })
  const at = fromCityWall(new Date(2099, 0, 9, 19, 0), zone).toISOString()
  expect((mockCreate.mock.calls[0][0] as { options: unknown[] }).options[0]).toEqual({ label: 'Fri, Jan 9 · 7:00 PM', starts_at: at })
})
