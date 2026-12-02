import type { PaymentHoldRow, RefundChoice, RefundOffer } from '../types'

/** Leaving this long or more before the start gets credit (`payment_refund_cutoff_hours()`, #454). */
export const REFUND_CUTOFF_HOURS = 24

/**
 * What leaving a paid game offers (#454): from the hold the player paid with (online or with
 * credit) and the start time. Null when they haven't paid online, so the normal leave applies.
 */
export function refundOffer(hold: PaymentHoldRow | null, priceCents: number | null, eventDate: string, now: number): RefundOffer | null {
  if (!hold?.paid_at || priceCents == null) return null
  const start = Date.parse(eventDate)
  if (!Number.isFinite(start) || start <= now) return null
  const early = start - now >= REFUND_CUTOFF_HOURS * 3_600_000
  const amountCents = hold.paid_cents ?? priceCents
  return { early, amountCents, defaultChoice: early ? 'credit' : 'none' }
}

/** The choices the sheet shows, in order. Inside 24 hours credit isn't one. */
export function refundChoices(offer: RefundOffer): RefundChoice[] {
  return offer.early ? ['credit', 'refund'] : ['none', 'refund']
}

/** Credit covers the whole price: Join spends it and skips checkout. */
export function canJoinWithCredit(balanceCents: number | null | undefined, priceCents: number | null | undefined): boolean {
  return balanceCents != null && priceCents != null && priceCents > 0 && balanceCents >= priceCents
}
