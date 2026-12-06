import type { PaymentHoldRow, RefundChoice, RefundOffer } from '../types'
export { creditLabel } from './creditLabel'

/** Leaving this long or more before the start gets credit (`payment_refund_cutoff_hours()`, #454). */
export const REFUND_CUTOFF_HOURS = 24

/** "open play credit" / "2 open play credits". Credits are open play only (#454). */
/**
 * What leaving a paid game offers (#454): from the hold the player paid with (online or with
 * credit) and the start time. Open play 24+ hours out gets a credit; inside 24 hours, or any
 * tournament (prices vary too much), only a refund request to the host or organizer. Null when
 * they haven't paid online, so the normal leave applies.
 */
export function refundOffer(hold: PaymentHoldRow | null, priceCents: number | null, eventDate: string, tournament: boolean, now: number): RefundOffer | null {
  if (!hold?.paid_at || priceCents == null) return null
  const start = Date.parse(eventDate)
  if (!Number.isFinite(start) || start <= now) return null
  // A Team pass (Dec 5 2026) leaves the same way, with a credit for every spot it paid for.
  const spots = Math.max(1, hold.spots ?? 1)
  const early = !tournament && start - now >= REFUND_CUTOFF_HOURS * 3_600_000
  return { early, tournament, team: spots > 1, spots, amountCents: hold.paid_cents ?? priceCents, defaultChoice: early ? 'credit' : 'none' }
}

/** Credits that expire within 30 days get a note (Dec 5 2026): the server reminds at 30 and 7. */
export const CREDIT_SOON_DAYS = 30
export function creditExpiresSoon(expiresAt: string, now: number): boolean {
  const t = Date.parse(expiresAt)
  return Number.isFinite(t) && t - now <= CREDIT_SOON_DAYS * 86_400_000
}

/** The choices the sheet shows, in order. Credit only for open play 24+ hours out. */
export function refundChoices(offer: RefundOffer): RefundChoice[] {
  return offer.early ? ['credit', 'refund'] : ['none', 'refund']
}

/** An open play credit at the game's store pays for it, whatever it costs now. */
export function canJoinWithCredit(spots: number | null | undefined): boolean {
  return spots != null && spots >= 1
}
