import React from 'react'
import { act, render } from '@testing-library/react-native'
import { __resetQueryCache } from '../lib/query'
import { forgetHoldDeadlines } from '../lib/payHoldDeadline'
import { usePayToJoin } from '../hooks/event/usePayToJoin'
import { PayToJoinPanel } from '../components/event/PayToJoinPanel'
import type { PayToJoinApi } from '../types'

/**
 * While a spot is held only the countdown's own text redraws (Dec 21 2026: the whole game page did,
 * every second, for ten minutes, because the hook's tick was the page's state), the hold is read once
 * on opening the page (it was read twice), and running out still turns the page to "Payment pending"
 * on the second it did before.
 */

jest.mock('expo-router', () => ({ useFocusEffect: () => {} }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../lib/openCheckout', () => ({ openCheckout: jest.fn(() => Promise.resolve()) }))
jest.mock('../lib/payHoldReminders', () => ({ scheduleHoldReminders: jest.fn(), clearHoldReminders: jest.fn() }))
jest.mock('../lib/sentry', () => ({ Sentry: { addBreadcrumb: jest.fn(), captureException: jest.fn() } }))
jest.mock('../contexts/session', () => ({
  useSession: () => ({ userId: 'me', isGuest: false, loading: false, session: { user: { email: 'me@example.com' } } }),
}))

let mockReads: Record<string, number> = {}
let mockHold: Record<string, unknown> | null
jest.mock('../lib/supabase', () => {
  const answer = (table: string) => {
    mockReads[table] = (mockReads[table] ?? 0) + 1
    if (table === 'event_payment_links') return { event_id: 'e1', product_url: 'https://shop.example/p', price_cents: 1200 }
    if (table === 'event_payment_holds') return mockHold
    return null
  }
  const chain = (table: string): unknown => new Proxy({}, {
    get: (_t, prop) => prop === 'then'
      ? (ok: (r: unknown) => unknown) => Promise.resolve({ data: answer(table), error: null }).then(ok)
      : () => chain(table),
  })
  return { supabase: { from: chain, rpc: async () => ({ data: null, error: null }), functions: { invoke: async () => ({ data: null, error: null }) } } }
})

const NOW = new Date('2026-12-19T18:00:00Z')
const flush = () => act(async () => { for (let i = 0; i < 40; i++) await Promise.resolve() })
/** Lets `seconds` pass one at a time, answering reads as they are made. */
const wait = async (seconds: number) => {
  for (let i = 0; i < seconds; i++) { act(() => { jest.advanceTimersByTime(1000) }); await flush() }
}

let pages = 0
let api: PayToJoinApi
function Page({ isAttending }: { isAttending: boolean }) {
  pages++
  api = usePayToJoin({ eventId: 'e1', isAttending, title: 'Friday' })
  return <PayToJoinPanel pay={api} isAttending={isAttending} />
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(NOW)
  __resetQueryCache()
  forgetHoldDeadlines()
  mockReads = {}
  // Held five minutes ago, five to go.
  mockHold = {
    id: 'h1', event_id: 'e1', user_id: 'me', held_at: '2026-12-19T17:55:00Z', expires_at: '2026-12-19T18:05:00Z',
    paid_at: null, released_at: null, left_at: null, spots: 1,
  }
  pages = 0
})
afterEach(() => { jest.useRealTimers() })

const open = async (isAttending = true) => {
  const r = render(<Page isAttending={isAttending} />)
  await flush()
  await flush()
  return r
}

it('20 seconds of a held spot: the countdown runs, the page is left alone', async () => {
  const r = await open()
  expect(r.getByTestId('pay-countdown').props.children).toBe('5:00')
  pages = 0
  const seen: string[] = []
  for (let i = 0; i < 20; i++) { await wait(1); seen.push(r.getByTestId('pay-countdown').props.children) }
  expect(new Set(seen).size).toBeGreaterThanOrEqual(19)
  expect(seen[19]).toMatch(/^4:4[01]$/)
  // The 15-second check reads the hold: reading and read, nothing per second.
  expect(pages).toBeLessThanOrEqual(4)
  r.unmount()
})

it('opening the page reads the hold once', async () => {
  const r = await open()
  expect(mockReads.event_payment_holds).toBe(1)
  r.unmount()
})

it('joining reads it again at once, and so does coming back to a page read moments ago', async () => {
  const r = await open(false)
  mockReads = {}
  r.rerender(<Page isAttending />)
  await flush()
  expect(mockReads.event_payment_holds).toBe(1)
  r.unmount()
  mockReads = {}
  const again = await open()
  expect(mockReads.event_payment_holds).toBe(1)
  again.unmount()
})

it('at 0:00 the page turns to Payment pending within a second, and to paid when the server says so', async () => {
  const r = await open()
  await wait(299)
  expect(api.state).toBe('held')
  expect(r.getByTestId('pay-countdown').props.children).toMatch(/^0:0[12]$/)
  await wait(2)
  expect(api.state).toBe('checking')
  expect(r.queryByTestId('pay-countdown')).toBeNull()
  expect(r.getByTestId('pay-pending')).toBeTruthy()
  mockHold = { ...mockHold, paid_at: '2026-12-19T18:05:10Z' }
  await wait(16)
  expect(api.state).toBe('paid')
  r.unmount()
})
