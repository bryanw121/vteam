/**
 * The New game form as a host uses it (Dec 21 2026): it opens ready to post, says what is missing at
 * the field instead of greying out Publish, and asks before throwing work away.
 */
import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

let mockParams: Record<string, string> = {}
const mockBack = jest.fn()
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ canGoBack: () => true, back: mockBack, push: jest.fn(), replace: mockReplace }),
  useIsFocused: () => true,
  Stack: { Screen: ({ options }: { options: { headerLeft?: () => React.ReactNode } }) => options.headerLeft?.() ?? null },
}))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'u1', loading: false }) }))

const mockRpc = jest.fn()
const mockRows: Record<string, unknown[]> = {}
jest.mock('../lib/supabase', () => {
  const from = (table: string) => {
    const q: Record<string, unknown> = {}
    let one = false
    for (const m of ['select', 'eq', 'not', 'order', 'limit', 'in', 'is', 'maybeSingle', 'single']) q[m] = () => { if (/single/i.test(m)) one = true; return q }
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: one ? mockRows[table]?.[0] ?? null : mockRows[table] ?? [], error: null }).then(ok)
    return q
  }
  return { supabase: { from, rpc: (...a: unknown[]) => mockRpc(...a) } }
})
jest.mock('../components/LocationPickerField', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    LocationPickerField: ({ onChange }: { onChange: (v: unknown) => void }) =>
      <Text testID="pick-place" onPress={() => onChange({ display: 'Zilker', latitude: 30.26, longitude: -97.77 })}>Search</Text>,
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
  mockReplace.mockClear()
  mockRpc.mockReset().mockResolvedValue({ data: ['e1'], error: null })
  for (const k of Object.keys(mockRows)) delete mockRows[k]
  mockRows.tags = [{ id: 'op', name: 'Open Play', category: 'event_type', display_order: 1 }, { id: 'bb', name: 'BB', category: 'skill_level', display_order: 2 }]
})

it('a new game can be posted touching only the place: it is Open Play, and starts later than now', async () => {
  await open()
  fireEvent.press(screen.getByTestId('pick-place'))
  await publish()
  expect(saved()).toHaveLength(1)
  expect(saved()[0]).toMatchObject({ p_event: { title: 'Open Play at Zilker', location: 'Zilker', latitude: 30.26, price: null, max_attendees: 18 }, p_tag_ids: ['op'] })
  expect(Date.parse(saved()[0].p_dates[0])).toBeGreaterThan(Date.now() + 59 * 60_000)
  // Straight to the game, with the share sheet open.
  expect(mockReplace).toHaveBeenCalledWith('/event/e1?posted=1')
  expect(mockBack).not.toHaveBeenCalled()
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
  await act(async () => { fireEvent.press(screen.getByTestId('event-pay-paid')) })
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
  mockRows.events = [{ ...LAST, location: 'Butler Park', latitude: 30.26, longitude: -97.75 }]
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

const LAST = { id: 'old', title: 'Sand open play at Zilker', description: 'Bring water', location: 'Zilker', latitude: 30.26, longitude: -97.77, surface: 'sand', event_date: '2026-01-06T01:00:00Z', duration_minutes: 90, max_attendees: 12, price: 10, venmo_handle: 'maya', requires_approval: false, club_id: null, cancelled_at: null, event_tags: [{ tag_id: 'op' }] }

it('starts at the last game’s weekday, length and limit; its place is one tap and brings its surface; its price isn’t assumed', async () => {
  mockRows.events = [LAST]
  await open()
  expect(hasUnsavedForm()).toBe(false)
  await publish()
  expect(screen.getByTestId('host-location-error').props.children).toBe(E.place)
  fireEvent.press(screen.getByTestId('host-place-0'))
  expect(screen.getByTestId('host-title-input').props.value).toBe('Sand open play at Zilker')
  await publish()
  expect(saved()[0].p_event).toMatchObject({ title: 'Sand open play at Zilker', surface: 'sand', duration_minutes: 90, max_attendees: 12, price: null })
  expect(new Date(saved()[0].p_dates[0]).getUTCDay()).toBe(new Date(LAST.event_date).getUTCDay())
})

it('Post again is ready to publish: the same game on a date still to come', async () => {
  mockRows.events = [LAST]
  await open({ again: 'old' })
  await publish()
  expect(saved()).toHaveLength(1)
  expect(saved()[0]).toMatchObject({ p_edit_id: null, p_event: { title: 'Sand open play at Zilker', location: 'Zilker', price: 10, venmo_handle: 'maya', description: 'Bring water' }, p_tag_ids: ['op'] })
  expect(Date.parse(saved()[0].p_dates[0])).toBeGreaterThan(Date.now())
})

it('clearing the name brings the written one back', async () => {
  await open()
  const name = () => screen.getByTestId('host-title-input')
  fireEvent.changeText(name(), 'Friday 6s')
  expect(name().props.value).toBe('Friday 6s')
  fireEvent.changeText(name(), '')
  expect(name().props.value).toBe('')
  fireEvent(name(), 'blur')
  expect(name().props.value).toBe('Open Play')
})
