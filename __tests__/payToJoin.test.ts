import { formatCountdown, holdMsLeft, holdState, isEmailLike, heldFooter, isFreshHold, needsHoldRecheck, payPhase, showsJoinAtOnce } from '../utils/payToJoin'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { formatCents } from '../utils/price'
import { clearAllHoldReminders, reminderDelays, scheduleHoldReminders, scheduledHoldIds } from '../lib/payHoldReminders'
import { toast } from '../lib/toast'
import type { PaymentHoldRow } from '../types'

jest.mock('../lib/toast', () => ({ toast: { show: jest.fn() } }))
let mockSessionUserId: string | null = 'u1'
jest.mock('../lib/sessionUser', () => ({ getSessionUser: async () => (mockSessionUserId ? { id: mockSessionUserId } : null) }))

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

  it('shows the 5- and 1-minute banners once each, with a Pay action', async () => {
    mockSessionUserId = 'u1'
    const onPay = jest.fn()
    scheduleHoldReminders('h1', hold().expires_at, 'Thursday drop-in', onPay, 'u1')
    scheduleHoldReminders('h1', hold().expires_at, 'Thursday drop-in', onPay, 'u1') // a re-render: no second set
    await jest.advanceTimersByTimeAsync(5 * 60_000)
    expect(toast.show).toHaveBeenCalledTimes(1)
    expect((toast.show as jest.Mock).mock.calls[0][0].message).toBe('5 min left to pay for Thursday drop-in')
    await jest.advanceTimersByTimeAsync(4 * 60_000)
    expect(toast.show).toHaveBeenCalledTimes(2)
    ;(toast.show as jest.Mock).mock.calls[1][0].action.onPress()
    expect(onPay).toHaveBeenCalled()
  })

  it("someone else signed in by the time it fires: no banner", async () => {
    mockSessionUserId = 'u1'
    scheduleHoldReminders('h1', hold().expires_at, 'A', jest.fn(), 'u1')
    mockSessionUserId = null
    await jest.advanceTimersByTimeAsync(20 * 60_000)
    expect(toast.show).not.toHaveBeenCalled()
    expect(scheduledHoldIds()).toEqual([])
  })

  it('clearing all drops every pending banner', () => {
    scheduleHoldReminders('h1', hold().expires_at, 'A', jest.fn())
    scheduleHoldReminders('h2', hold({ id: 'h2' }).expires_at, 'B', jest.fn())
    clearAllHoldReminders()
    expect(scheduledHoldIds()).toEqual([])
    jest.advanceTimersByTime(20 * 60_000)
    expect(toast.show).not.toHaveBeenCalled()
  })
})

describe('payment pending (Dec 3 2026)', () => {
  it('says pending once the player opened the checkout, until the order shows up', () => {
    expect(payPhase('held', false)).toBe('held')
    expect(payPhase('held', true)).toBe('pending')
    expect(payPhase('checking', false)).toBe('pending')
    expect(payPhase('paid', true)).toBe('paid')
    expect(payPhase('released', true)).toBe('released')
    expect(payPhase('none', false)).toBe('none')
  })

  it('never puts the Pay button or a countdown back on screen while pending (people paid twice)', () => {
    const panel = readFileSync(resolve(__dirname, '../components/event/PayToJoinPanel.tsx'), 'utf8')
    const pending = panel.slice(panel.indexOf('function PendingPanel'), panel.indexOf('function AltEmail'))
    expect(pending).not.toMatch(/<Button\b/)
    expect(pending).not.toMatch(/formatCountdown|msLeft|checkNow/)
    expect(panel).toMatch(/if \(pay\.phase === 'pending'\) return <PendingPanel/)
    // No "pay now" banners once they've gone to pay.
    const hook = readFileSync(resolve(__dirname, '../hooks/event/usePayToJoin.ts'), 'utf8')
    expect(hook).toMatch(/state === 'held' && !checkoutOpened\) scheduleHoldReminders/)
  })
})

describe('leaving and joining a paid game (Dec 3 2026)', () => {
  // Joined, left 12 s later, then the pay sheet popped up with Pay for a game he had left.
  it('a hold the player left is nothing to pay for', () => {
    const left = hold({ left_at: new Date(T0 + 12_000).toISOString() })
    expect(holdState(left, T0 + 15_000)).toBe('none')
    expect(isFreshHold(left, T0 + 15_000)).toBe(false)
    expect(holdState(hold({ left_at: 'x', paid_at: 'y' }), T0)).toBe('paid')
  })

  // Join shows the player in before the server saves it, so the first read found no hold and
  // the sheet never opened: keep looking while in with no live hold.
  it('keeps looking for the hold while the player shows as in', () => {
    expect(needsHoldRecheck(true, null)).toBe(true)
    expect(needsHoldRecheck(true, hold({ left_at: 'x' }))).toBe(true)
    expect(needsHoldRecheck(true, hold({ released_at: 'x' }))).toBe(true)
    expect(needsHoldRecheck(true, hold())).toBe(false)
    expect(needsHoldRecheck(false, null)).toBe(false)
  })

  // Pattern guard: the hook must read every hold column the rules look at, or a rule silently
  // sees undefined (left_at was missing from the read).
  it('the hold read selects every column the rules use', () => {
    const rules = readFileSync(resolve(__dirname, '../utils/payToJoin.ts'), 'utf8')
    const hook = readFileSync(resolve(__dirname, '../hooks/event/usePayToJoin.ts'), 'utf8')
    const columns = (hook.match(/HOLD_COLUMNS = '([^']+)'/)?.[1] ?? '').split(',').map((c) => c.trim())
    const used = new Set([...rules.matchAll(/hold\.([a-z_]+)/g)].map((m) => m[1]))
    for (const col of used) expect(columns).toContain(col)
  })
})

describe('Join on a paid game never says you are in (Dec 3 2026)', () => {
  it('waits for the server on a paid game, except for hosts', () => {
    expect(showsJoinAtOnce(true, false)).toBe(false)
    expect(showsJoinAtOnce(true, true)).toBe(true)
    expect(showsJoinAtOnce(false, false)).toBe(true)
  })

  it('the footer says what is left to do until paid', () => {
    expect(heldFooter('held', 1200, 581_000)).toEqual({ label: expect.stringMatching(/^Pay \$12(\.00)? · 9:41$/), pending: false })
    expect(heldFooter('pending', 1200, 0)).toEqual({ label: 'Payment pending', pending: true })
    for (const phase of ['none', 'paid', 'released'] as const) expect(heldFooter(phase, 1200, 0)).toBeNull()
  })
})
