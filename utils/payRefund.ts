import type { CreditKind, PaymentHoldRow, RefundChoice, RefundOffer } from '../types'

/** Leaving this long or more before the start gets credit (`payment_refund_cutoff_hours()`, #454). */
export const REFUND_CUTOFF_HOURS = 24

/** Which kind of credit a game gives and takes: the same split as points (`event_credit_kind()`). */
export function creditKind(isTournament: boolean): CreditKind {
  return isTournament ? 'tournament' : 'open_play'
}

/** "open play" / "tournament". */
export function kindName(kind: CreditKind): string {
  return kind === 'tournament' ? 'tournament' : 'open play'
}

/** "open play credit" / "tournament credit"; `n` > 1 says how many. */
export function creditLabel(kind: CreditKind, n = 1): string {
  return n > 1 ? `${n} ${kindName(kind)} credits` : `${kindName(kind)} credit`
}

/** "an open play credit" / "a tournament credit". */
export function aCredit(kind: CreditKind): string {
  return `${kind === 'open_play' ? 'an' : 'a'} ${creditLabel(kind)}`
}

/**
 * What leaving a paid game offers (#454): from the hold the player paid with (online or with
 * credit) and the start time. Null when they haven't paid online, so the normal leave applies.
 */
export function refundOffer(hold: PaymentHoldRow | null, priceCents: number | null, eventDate: string, kind: CreditKind, now: number): RefundOffer | null {
  if (!hold?.paid_at || priceCents == null) return null
  const start = Date.parse(eventDate)
  if (!Number.isFinite(start) || start <= now) return null
  const early = start - now >= REFUND_CUTOFF_HOURS * 3_600_000
  return { early, kind, amountCents: hold.paid_cents ?? priceCents, defaultChoice: early ? 'credit' : 'none' }
}

/** The choices the sheet shows, in order. Inside 24 hours credit isn't one. */
export function refundChoices(offer: RefundOffer): RefundChoice[] {
  return offer.early ? ['credit', 'refund'] : ['none', 'refund']
}

/** A credit of the game's kind at its store pays for it, whatever it costs now. */
export function canJoinWithCredit(spots: number | null | undefined): boolean {
  return spots != null && spots >= 1
}
