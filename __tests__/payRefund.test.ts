import { canJoinWithCredit, refundChoices, refundOffer, REFUND_CUTOFF_HOURS } from '../utils/payRefund'
import type { PaymentHoldRow } from '../types'

const NOW = Date.parse('2026-12-02T18:00:00Z')
const H = 3_600_000
const hold = (over: Partial<PaymentHoldRow> = {}): PaymentHoldRow => ({
  id: 'h', event_id: 'e', user_id: 'u', held_at: '2026-12-01T00:00:00Z', expires_at: '2026-12-01T00:10:00Z',
  paid_at: '2026-12-01T00:05:00Z', released_at: null, alt_email: null, paid_cents: null, paid_with: 'squarespace', ...over,
})
const at = (hoursFromNow: number) => new Date(NOW + hoursFromNow * H).toISOString()

describe('refund credit (#454)', () => {
  it('24 hours or more out: credit, pre-selected, for what they paid', () => {
    const o = refundOffer(hold({ paid_cents: 1000 }), 1200, at(REFUND_CUTOFF_HOURS), NOW)
    expect(o).toEqual({ early: true, amountCents: 1000, defaultChoice: 'credit' })
    expect(refundChoices(o!)).toEqual(['credit', 'refund'])
  })

  it('falls back to the price when the amount paid is unknown (paid before #454)', () => {
    expect(refundOffer(hold(), 1200, at(48), NOW)?.amountCents).toBe(1200)
  })

  it('inside 24 hours: no credit, just leave by default, asking stays possible', () => {
    const o = refundOffer(hold(), 1200, at(REFUND_CUTOFF_HOURS - 0.01), NOW)
    expect(o).toMatchObject({ early: false, defaultChoice: 'none' })
    expect(refundChoices(o!)).toEqual(['none', 'refund'])
  })

  it('nothing to offer: not paid, no price, or the game has started', () => {
    expect(refundOffer(hold({ paid_at: null }), 1200, at(48), NOW)).toBeNull()
    expect(refundOffer(null, 1200, at(48), NOW)).toBeNull()
    expect(refundOffer(hold(), null, at(48), NOW)).toBeNull()
    expect(refundOffer(hold(), 1200, at(-1), NOW)).toBeNull()
  })

  it('credit pays only when it covers the whole price', () => {
    expect(canJoinWithCredit(1200, 1200)).toBe(true)
    expect(canJoinWithCredit(1500, 1200)).toBe(true)
    expect(canJoinWithCredit(1000, 1200)).toBe(false)
    expect(canJoinWithCredit(null, 1200)).toBe(false)
    expect(canJoinWithCredit(1200, null)).toBe(false)
  })

  it('the app and the database agree on the cutoff', () => {
    const fs = require('node:fs') as typeof import('node:fs')
    const sql = fs.readFileSync('supabase/migrations/20261202170000_payment_credit.sql', 'utf8')
    expect(sql).toMatch(new RegExp(`payment_refund_cutoff_hours\\(\\) returns integer language sql immutable as \\$\\$ select ${REFUND_CUTOFF_HOURS} \\$\\$`))
  })
})
