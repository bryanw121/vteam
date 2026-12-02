import { readFileSync } from 'node:fs'
import { aCredit, canJoinWithCredit, creditKind, creditLabel, refundChoices, refundOffer, REFUND_CUTOFF_HOURS } from '../utils/payRefund'
import type { PaymentHoldRow } from '../types'

const NOW = Date.parse('2026-12-02T18:00:00Z')
const H = 3_600_000
const hold = (over: Partial<PaymentHoldRow> = {}): PaymentHoldRow => ({
  id: 'h', event_id: 'e', user_id: 'u', held_at: '2026-12-01T00:00:00Z', expires_at: '2026-12-01T00:10:00Z',
  paid_at: '2026-12-01T00:05:00Z', released_at: null, alt_email: null, paid_cents: null, paid_with: 'squarespace', ...over,
})
const at = (hoursFromNow: number) => new Date(NOW + hoursFromNow * H).toISOString()
const MIGRATION = readFileSync('supabase/migrations/20261202170000_payment_credit.sql', 'utf8')

describe('refund credit (#454): a credit is a spot of a kind of game, not an amount', () => {
  it('24 hours or more out: an open play credit, pre-selected', () => {
    const o = refundOffer(hold({ paid_cents: 1000 }), 1200, at(REFUND_CUTOFF_HOURS), 'open_play', NOW)
    expect(o).toEqual({ early: true, kind: 'open_play', amountCents: 1000, defaultChoice: 'credit' })
    expect(refundChoices(o!)).toEqual(['credit', 'refund'])
  })

  it('a money-back request is worth what they paid, or the price when that is unknown', () => {
    expect(refundOffer(hold({ paid_cents: 1000 }), 1200, at(48), 'open_play', NOW)?.amountCents).toBe(1000)
    expect(refundOffer(hold(), 1200, at(48), 'open_play', NOW)?.amountCents).toBe(1200)
  })

  it('inside 24 hours: no credit, just leave by default, asking stays possible', () => {
    const o = refundOffer(hold(), 1200, at(REFUND_CUTOFF_HOURS - 0.01), 'tournament', NOW)
    expect(o).toMatchObject({ early: false, kind: 'tournament', defaultChoice: 'none' })
    expect(refundChoices(o!)).toEqual(['none', 'refund'])
  })

  it('nothing to offer: not paid, no price, or the game has started', () => {
    expect(refundOffer(hold({ paid_at: null }), 1200, at(48), 'open_play', NOW)).toBeNull()
    expect(refundOffer(null, 1200, at(48), 'open_play', NOW)).toBeNull()
    expect(refundOffer(hold(), null, at(48), 'open_play', NOW)).toBeNull()
    expect(refundOffer(hold(), 1200, at(-1), 'open_play', NOW)).toBeNull()
  })

  it('one credit pays for a game of its kind whatever the game costs', () => {
    expect(canJoinWithCredit(1)).toBe(true)
    expect(canJoinWithCredit(3)).toBe(true)
    expect(canJoinWithCredit(0)).toBe(false)
    expect(canJoinWithCredit(null)).toBe(false)
  })

  it('names the credit the way players say it', () => {
    expect(creditKind(false)).toBe('open_play')
    expect(creditKind(true)).toBe('tournament')
    expect(creditLabel('open_play')).toBe('open play credit')
    expect(creditLabel('tournament', 2)).toBe('2 tournament credits')
    expect(aCredit('open_play')).toBe('an open play credit')
    expect(aCredit('tournament')).toBe('a tournament credit')
  })

  it('the app and the database agree on the cutoff and the kinds', () => {
    expect(MIGRATION).toMatch(new RegExp(`payment_refund_cutoff_hours\\(\\) returns integer language sql immutable as \\$\\$ select ${REFUND_CUTOFF_HOURS} \\$\\$`))
    // event_credit_kind(): tagged Tournament → tournament, else open play, as creditKind(isTournamentEvent()).
    expect(MIGRATION).toMatch(/lower\(t\.name\) = 'tournament'\s*\) then 'tournament' else 'open_play' end/)
    // No amount column on the ledger: a credit can never turn into "pay the difference".
    const ledger = MIGRATION.slice(MIGRATION.indexOf('create table public.payment_credits'), MIGRATION.indexOf('create index payment_credits_user_store_idx'))
    expect(ledger).not.toMatch(/cents/)
    expect(ledger).toMatch(/spots integer not null check \(spots in \(1, -1\)\)/)
  })
})
