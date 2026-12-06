import { readFileSync } from 'node:fs'
import { creditExpiresSoon } from '../utils/creditExpiry'
import { canJoinWithCredit, creditLabel, refundChoices, refundOffer, REFUND_CUTOFF_HOURS } from '../utils/payRefund'
import type { PaymentHoldRow } from '../types'

const NOW = Date.parse('2026-12-02T18:00:00Z')
const H = 3_600_000
const hold = (over: Partial<PaymentHoldRow> = {}): PaymentHoldRow => ({
  id: 'h', event_id: 'e', user_id: 'u', held_at: '2026-12-01T00:00:00Z', expires_at: '2026-12-01T00:10:00Z',
  paid_at: '2026-12-01T00:05:00Z', released_at: null, alt_email: null, paid_cents: null, paid_with: 'squarespace', ...over,
})
const at = (hoursFromNow: number) => new Date(NOW + hoursFromNow * H).toISOString()
const MIGRATION = readFileSync('supabase/migrations/20261202170000_payment_credit.sql', 'utf8')

describe('refund credit (#454): an open play credit is a spot, not an amount; tournaments go through the organizer', () => {
  it('24 hours or more out: an open play credit, pre-selected', () => {
    const o = refundOffer(hold({ paid_cents: 1000 }), 1200, at(REFUND_CUTOFF_HOURS), false, NOW)
    expect(o).toEqual({ early: true, tournament: false, team: false, spots: 1, amountCents: 1000, defaultChoice: 'credit' })
    expect(refundChoices(o!)).toEqual(['credit', 'refund'])
  })

  it('a money-back request is worth what they paid, or the price when that is unknown', () => {
    expect(refundOffer(hold({ paid_cents: 1000 }), 1200, at(48), false, NOW)?.amountCents).toBe(1000)
    expect(refundOffer(hold(), 1200, at(48), false, NOW)?.amountCents).toBe(1200)
  })

  it('inside 24 hours: no credit, just leave by default, asking stays possible', () => {
    const o = refundOffer(hold(), 1200, at(REFUND_CUTOFF_HOURS - 0.01), false, NOW)
    expect(o).toMatchObject({ early: false, tournament: false, defaultChoice: 'none' })
    expect(refundChoices(o!)).toEqual(['none', 'refund'])
  })

  it('a tournament never offers credit, even a week out: the organizer decides', () => {
    const o = refundOffer(hold(), 4000, at(24 * 7), true, NOW)
    expect(o).toMatchObject({ early: false, tournament: true, amountCents: 4000, defaultChoice: 'none' })
    expect(refundChoices(o!)).toEqual(['none', 'refund'])
  })

  it('nothing to offer: not paid, no price, or the game has started', () => {
    expect(refundOffer(hold({ paid_at: null }), 1200, at(48), false, NOW)).toBeNull()
    expect(refundOffer(null, 1200, at(48), false, NOW)).toBeNull()
    expect(refundOffer(hold(), null, at(48), false, NOW)).toBeNull()
    expect(refundOffer(hold(), 1200, at(-1), false, NOW)).toBeNull()
  })

  it('one credit pays for a game of its kind whatever the game costs', () => {
    expect(canJoinWithCredit(1)).toBe(true)
    expect(canJoinWithCredit(3)).toBe(true)
    expect(canJoinWithCredit(0)).toBe(false)
    expect(canJoinWithCredit(null)).toBe(false)
  })

  it('names the credit the way players say it', () => {
    expect(creditLabel()).toBe('open play credit')
    expect(creditLabel(2)).toBe('2 open play credits')
  })

  it('the app and the database agree on the cutoff and the kinds', () => {
    expect(MIGRATION).toMatch(new RegExp(`payment_refund_cutoff_hours\\(\\) returns integer language sql immutable as \\$\\$ select ${REFUND_CUTOFF_HOURS} \\$\\$`))
    // Tournaments as the app decides them (isTournamentEvent: tagged Tournament) get no credit on the server either.
    expect(MIGRATION).toMatch(/event_is_tournament[\s\S]*lower\(t\.name\) = 'tournament'/)
    expect(MIGRATION).toMatch(/if v_tournament then raise exception 'tournament refunds go through the organizer'/)
    expect(MIGRATION).toMatch(/if public\.event_is_tournament\(p_event_id\) then raise exception 'no credit for this game'/)
    // No amount column on the ledger: a credit can never turn into "pay the difference".
    const ledger = MIGRATION.slice(MIGRATION.indexOf('create table public.payment_credits'), MIGRATION.indexOf('create index payment_credits_user_store_idx'))
    expect(ledger).not.toMatch(/cents/)
    expect(ledger).toMatch(/spots integer not null check \(spots in \(1, -1\)\)/)
  })

  it('a team pass leaves like one spot, with a credit for every spot (Dec 5 2026)', () => {
    const early = refundOffer(hold({ spots: 6, paid_cents: 6600 }), 1200, at(48), false, NOW)
    expect(early).toMatchObject({ early: true, team: true, spots: 6, amountCents: 6600, defaultChoice: 'credit' })
    expect(refundChoices(early!)).toEqual(['credit', 'refund'])
    const late = refundOffer(hold({ spots: 6 }), 6600, at(REFUND_CUTOFF_HOURS - 1), false, NOW)
    expect(late).toMatchObject({ early: false, team: true, defaultChoice: 'none' })
    expect(refundChoices(late!)).toEqual(['none', 'refund'])
  })
})

describe('creditExpiresSoon (Dec 5 2026)', () => {
  const now = Date.parse('2026-12-05T12:00:00Z')
  it('within 30 days is soon; later is not', () => {
    expect(creditExpiresSoon('2026-12-20T12:00:00Z', now)).toBe(true)
    expect(creditExpiresSoon('2027-01-04T12:00:00Z', now)).toBe(true)
    expect(creditExpiresSoon('2027-01-05T13:00:00Z', now)).toBe(false)
    expect(creditExpiresSoon('2027-12-05T12:00:00Z', now)).toBe(false)
    expect(creditExpiresSoon('not a date', now)).toBe(false)
  })
})
