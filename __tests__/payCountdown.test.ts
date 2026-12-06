/**
 * The pay-to-join countdown (Dec 6 2026): on a phone whose clock was a few seconds off, or a screen
 * that sat open before Join, a hold just made showed 10:12 (or 9:48) and the seconds stepped
 * unevenly. These hold the rules: a hold just made starts at exactly 10:00 whatever the device's
 * clock, never shows more than its length, and steps once per second, every second.
 */
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'
import { countdownMsLeft, formatCountdown, holdDeadline, holdLengthMs, holdState, nextCountdownTick, HOLD_FRESH_MS } from '../utils/payToJoin'
import { forgetHoldDeadlines, holdDeadlineFor } from '../lib/payHoldDeadline'
import type { PaymentHoldRow } from '../types'

const T0 = Date.UTC(2026, 11, 10, 1, 0) // the server's clock when the player got in
const LEN = 10 * 60_000
const hold = (over: Partial<PaymentHoldRow> = {}): PaymentHoldRow => ({
  id: 'h1', event_id: 'e1', user_id: 'u1',
  held_at: new Date(T0).toISOString(), expires_at: new Date(T0 + LEN).toISOString(),
  paid_at: null, released_at: null, alt_email: null, ...over,
})
/** What the screen shows at device time `now` for a hold first seen at device time `seenAt`. */
const shown = (h: PaymentHoldRow, seenAt: number, now: number) => formatCountdown(countdownMsLeft(holdDeadline(h, seenAt), now, holdLengthMs(h)))

describe('pay countdown starts at 10:00 (Dec 6 2026)', () => {
  it.each([-14_000, -12_000, -3_000, 0, 800, 3_000, 12_000, 14_000])('a hold just made shows 10:00 when the device clock is %i ms off', skew => {
    // The hold arrives about a second after the server made it; the device clock is `skew` off.
    const seenAt = T0 + 900 + skew
    expect(shown(hold(), seenAt, seenAt)).toBe('10:00')
    expect(shown(hold(), seenAt, seenAt + 999)).toBe('10:00')
    expect(shown(hold(), seenAt, seenAt + 1_001)).toBe('9:59')
  })

  it('never shows more than the hold length, whatever the clocks or a stale draw', () => {
    for (let skew = -10 * 60_000; skew <= 10 * 60_000; skew += 7_000) {
      for (const late of [0, 5_000, HOLD_FRESH_MS, 3 * 60_000]) {
        const seenAt = T0 + late + skew
        // A draw timed before the hold was seen (the screen's last tick) included.
        for (const now of [seenAt - 30_000, seenAt, seenAt + 1_000]) {
          expect(countdownMsLeft(holdDeadline(hold(), seenAt), now, LEN)).toBeLessThanOrEqual(LEN)
        }
      }
    }
  })

  it('an older hold ends at the server time, a reload keeps the first deadline', () => {
    forgetHoldDeadlines()
    // Opened 4 minutes in on a clock in step with the server: 6:00 left.
    expect(shown(hold(), T0 + 4 * 60_000, T0 + 4 * 60_000)).toBe('6:00')
    const first = holdDeadlineFor(hold(), T0 + 900)
    expect(holdDeadlineFor(hold(), T0 + 5 * 60_000)).toBe(first)
    // The server changed the hold: worked out again.
    expect(holdDeadlineFor(hold({ expires_at: new Date(T0 + LEN + 60_000).toISOString() }), T0 + 5 * 60_000)).not.toBe(first)
  })

  it('"Confirming your payment" comes when the countdown reaches 0:00, not before', () => {
    const seenAt = T0 - 12_000 + 900 // phone 12 s behind the server
    const deadline = holdDeadline(hold(), seenAt)
    expect(holdState(hold(), deadline - 1, deadline)).toBe('held')
    expect(formatCountdown(countdownMsLeft(deadline, deadline - 1, LEN))).toBe('0:01')
    expect(holdState(hold(), deadline, deadline)).toBe('checking')
  })
})

describe('pay countdown steps once a second (Dec 6 2026)', () => {
  it('shows every second from 10:00 to 0:00 once, in order, with late timers', () => {
    const deadline = 1_000_000 + LEN
    let now = 1_000_000 + 437 // ticking starts at any moment
    const seen: string[] = [formatCountdown(countdownMsLeft(deadline, now, LEN))]
    let lateBy = 0
    while (now < deadline + 2_000) {
      lateBy = (lateBy * 7 + 13) % 41 // timers fire 0–40 ms late
      now += nextCountdownTick(deadline - now) + lateBy
      const label = formatCountdown(countdownMsLeft(deadline, now, LEN))
      if (label !== seen[seen.length - 1]) seen.push(label)
      else if (now < deadline) throw new Error(`redrew ${label} twice in a row at ${deadline - now} ms left`)
    }
    expect(seen).toHaveLength(601)
    expect(seen[0]).toBe('10:00')
    expect(seen[1]).toBe('9:59')
    expect(seen[600]).toBe('0:00')
  })
})

describe('countdowns use the device deadline (Dec 6 2026)', () => {
  // The pattern: a countdown worked out as server time minus the device clock. Only the pay rules
  // and the reminder scheduler (which is given the device deadline) may do that arithmetic.
  const ALLOWED = new Set(['utils/payToJoin.ts', 'lib/payHoldReminders.ts'])
  const root = resolve(__dirname, '..')
  const files = (dir: string): string[] => readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
  it('no screen subtracts the clock from a server end time', () => {
    const offenders = ['app', 'components', 'hooks', 'lib', 'utils'].flatMap(d => files(join(root, d)))
      .map(p => relative(root, p))
      .filter(p => !ALLOWED.has(p))
      .filter(p => /(Date\.parse|new Date)\([^)]*(expires_at|expiresAt|ends_at)[^)]*\)\s*(\.getTime\(\))?\s*-\s*(Date\.now\(\)|now\b)/.test(readFileSync(join(root, p), 'utf8')))
    expect(offenders).toEqual([])
  })
})
