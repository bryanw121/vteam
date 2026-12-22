/**
 * The New game form as a host uses it (Dec 21 2026): it opens ready to post, says what is missing at
 * the field instead of greying out Publish, and asks before throwing work away.
 */
import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

let mockParams: Record<string, string> = {}
const mockBack = jest.fn()
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ canGoBack: () => true, back: mockBack, push: jest.fn(), replace: jest.fn() }),
  useIsFocused: () => true,
  Stack: { Screen: ({ options }: { options: { headerLeft?: () => React.ReactNode } }) => options.headerLeft?.() ?? null },
}))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'u1', loading: false }) }))

const mockRpc = jest.fn()
const mockRows: Record<string, unknown[]> = {}
jest.mock('../lib/supabase', () => {
  const from = (table: string) => {
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'not', 'order', 'limit', 'in', 'is', 'maybeSingle', 'single']) q[m] = () => q
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: mockRows[table] ?? [], error: null }).then(ok)
    return q
  }
  return { supabase: { from, rpc: (...a: unknown[]) => mockRpc(...a) } }
})
jest.mock('../components/LocationPickerField', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    LocationPickerField: ({ value, onChange }: { value: { display: string } | null; onChange: (v: unknown) => void }) =>
      <Text testID="pick-place" onPress={() => onChange({ display: 'Zilker', latitude: 30.26, longitude: -97.77 })}>{value?.display ?? 'none'}</Text>,
  }
})

import HostEventScreen from '../app/(app)/host'
import { __resetQueryCache } from '../lib/query'
import { hasUnsavedForm } from '../lib/unsavedForm'
import { HOST_FORM_ERRORS as E } from '../constants/hostFormErrors'

jest.setTimeout(30_000)
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }
/** Lets the form's reads land. */
const settle = () => act(async () => { for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 0)) })
async function open(params: Record<string, string> = {}) {
  mockParams = params
  const r = render(<SafeAreaProvider initialMetrics={metrics}><HostEventScreen /></SafeAreaProvider>)
  await settle()
  expect(screen.queryByTestId('host-tags-loading')).toBeNull()
  return r
}
const publish = async () => { await act(async () => { fireEvent.press(screen.getByTestId('host-submit')) }); await settle() }
const saved = () => mockRpc.mock.calls.filter(c => c[0] === 'save_event').map(c => c[1])

beforeEach(() => {
  __resetQueryCache()
  mockBack.mockClear()
  mockRpc.mockReset().mockResolvedValue({ data: ['e1'], error: null })
  for (const k of Object.keys(mockRows)) delete mockRows[k]
  mockRows.tags = [{ id: 'op', name: 'Open Play', category: 'event_type', display_order: 1 }, { id: 'bb', name: 'BB', category: 'skill_level', display_order: 2 }]
})

it('a new game can be posted touching only the place: it is Open Play, and starts later than now', async () => {
  await open({ maxAttendees: '18' })
  fireEvent.press(screen.getByTestId('pick-place'))
  await publish()
  expect(saved()).toHaveLength(1)
  expect(saved()[0]).toMatchObject({ p_event: { title: 'Open Play', location: 'Zilker', latitude: 30.26, price: null, max_attendees: 18 }, p_tag_ids: ['op'] })
  expect(Date.parse(saved()[0].p_dates[0])).toBeGreaterThan(Date.now() + 59 * 60_000)
  expect(mockBack).toHaveBeenCalledTimes(1)
})

it('Publish can always be pressed, and says what is missing at the field', async () => {
  await open()
  await publish()
  expect(screen.getByTestId('host-location-error').props.children).toBe(E.place)
  expect(saved()).toHaveLength(0)
  fireEvent.press(screen.getByTestId('pick-place'))
  expect(screen.queryByTestId('host-location-error')).toBeNull()
})

it.each([['venmo', E.venmoPrice], ['squarespace', E.product]])('a %s game without its price is never sent as free', async (mode, message) => {
  await open()
  fireEvent.press(screen.getByTestId('pick-place'))
  await act(async () => { fireEvent.press(screen.getByTestId(`event-pay-${mode}`)) })
  await publish()
  expect(screen.getByTestId('host-price-error').props.children).toBe(message)
  expect(saved()).toHaveLength(0)
  fireEvent.press(screen.getByTestId('event-pay-free'))
  await publish()
  expect(saved()).toHaveLength(1)
})

it('a venue that came with only a name is placed by the host’s last game there, or asked for again', async () => {
  const first = await open({ location: 'Butler Park' })
  await publish()
  expect(screen.getByTestId('host-location-error').props.children).toBe(E.placeAgain)
  first.unmount()
  __resetQueryCache()
  mockRows.events = [{ location: 'Butler Park', latitude: 30.26, longitude: -97.75 }]
  await open({ location: 'Butler Park' })
  await publish()
  expect(saved()[0].p_event).toMatchObject({ location: 'Butler Park', latitude: 30.26, longitude: -97.75 })
})

it('Back leaves an untouched form at once, and asks once something changed', async () => {
  await open({ maxAttendees: '18' })
  expect(hasUnsavedForm()).toBe(false)
  fireEvent.press(screen.getByTestId('host-back'))
  expect(mockBack).toHaveBeenCalledTimes(1)
  fireEvent.changeText(screen.getByTestId('host-title-input'), 'Friday 6s')
  expect(hasUnsavedForm()).toBe(true)
  fireEvent.press(screen.getByTestId('host-back'))
  expect(mockBack).toHaveBeenCalledTimes(1)
  expect(screen.getByText('Discard this game?')).toBeTruthy()
  fireEvent.press(screen.getByTestId('host-discard-confirm'))
  expect(mockBack).toHaveBeenCalledTimes(2)
})
