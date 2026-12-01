import { formatCents, formatCountdown, holdMsLeft, holdState, isEmailLike, isFreshHold, reminderDelays } from '../utils/payToJoin'
import { clearAllHoldReminders, scheduleHoldReminders, scheduledHoldIds } from '../lib/payHoldReminders'
import { toast } from '../lib/toast'
import type { PaymentHoldRow } from '../types'

jest.mock('../lib/toast', () => ({ toast: { show: jest.fn() } }))

const T0 = Date.UTC(2026, 11, 10, 1, 0)
const hold = (over: Partial<PaymentHoldRow> = {}): PaymentHoldRow => ({
  id: 'h1', event_id: 'e1', user_id: 'u1',
  held_at: new Date(T0).toISOString(), expires_at: new Date(T0 + 10 * 60_000).toISOString(),
  paid_at: null, released_at: null, alt_email: null, ...over,
})

describe('pay to join rules (#448)', () => {
  it('reads the hold state the way the server decides it', () => {
    expect(holdState(null, T0)).toBe('none')
    expect(holdState(hold(), T0 + 60_000)).toBe('held')
    expect(holdState(hold(), T0 + 10 * 60_000 + 1)).toBe('checking')
    expect(holdState(hold({ paid_at: 'x' }), T0 + 20 * 60_000)).toBe('paid')
    expect(holdState(hold({ released_at: 'x' }), T0 + 20 * 60_000)).toBe('released')
  })

  it('counts down in m:ss and never below zero', () => {
    expect(holdMsLeft(hold(), T0 + 2 * 60_000 + 18_000)).toBe(7 * 60_000 + 42_000)
    expect(formatCountdown(7 * 60_000 + 42_000)).toBe('7:42')
    expect(formatCountdown(8_400)).toBe('0:09')
    expect(formatCountdown(-5)).toBe('0:00')
    expect(holdMsLeft(hold(), T0 + 11 * 60_000)).toBe(0)
  })

  it('prices in dollars without needless cents', () => {
    expect(formatCents(1200)).toBe('$12')
    expect(formatCents(1250)).toBe('$12.50')
  })

  it('reminds at 5 and 1 minutes left, skipping ones already past', () => {
    expect(reminderDelays(hold().expires_at, T0)).toEqual([{ minutes: 5, inMs: 5 * 60_000 }, { minutes: 1, inMs: 9 * 60_000 }])
    expect(reminderDelays(hold().expires_at, T0 + 6 * 60_000)).toEqual([{ minutes: 1, inMs: 3 * 60_000 }])
    expect(reminderDelays(hold().expires_at, T0 + 9.5 * 60_000)).toEqual([])
  })

  it('opens the sheet only for a hold that just started', () => {
    expect(isFreshHold(hold(), T0 + 5_000)).toBe(true)
    expect(isFreshHold(hold(), T0 + 3 * 60_000)).toBe(false)
    expect(isFreshHold(hold({ paid_at: 'x' }), T0)).toBe(false)
  })

  it('checks an entered email loosely', () => {
    expect(isEmailLike(' jp.volley@example.com ')).toBe(true)
    expect(isEmailLike('jp.volley@example')).toBe(false)
    expect(isEmailLike('not an email')).toBe(false)
  })
})

describe('hold banners on any screen (#448)', () => {
  beforeEach(() => { jest.useFakeTimers({ doNotFake: ['nextTick'] }); jest.setSystemTime(T0); (toast.show as jest.Mock).mockClear() })
  afterEach(() => { clearAllHoldReminders(); jest.useRealTimers() })

  it('shows the 5- and 1-minute banners once each, with a Pay action', () => {
    const onPay = jest.fn()
    scheduleHoldReminders('h1', hold().expires_at, 'Thursday drop-in', onPay)
    scheduleHoldReminders('h1', hold().expires_at, 'Thursday drop-in', onPay) // a re-render: no second set
    jest.advanceTimersByTime(5 * 60_000)
    expect(toast.show).toHaveBeenCalledTimes(1)
    expect((toast.show as jest.Mock).mock.calls[0][0].message).toBe('5 min left to pay for Thursday drop-in')
    jest.advanceTimersByTime(4 * 60_000)
    expect(toast.show).toHaveBeenCalledTimes(2)
    ;(toast.show as jest.Mock).mock.calls[1][0].action.onPress()
    expect(onPay).toHaveBeenCalled()
  })

  it('a sign-out clears every pending banner', () => {
    scheduleHoldReminders('h1', hold().expires_at, 'A', jest.fn())
    scheduleHoldReminders('h2', hold({ id: 'h2' }).expires_at, 'B', jest.fn())
    clearAllHoldReminders()
    expect(scheduledHoldIds()).toEqual([])
    jest.advanceTimersByTime(20 * 60_000)
    expect(toast.show).not.toHaveBeenCalled()
  })
})
