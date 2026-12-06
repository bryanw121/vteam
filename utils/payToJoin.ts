/**
 * Pay to join with Squarespace (#448): the rules the player's screens follow. Pure, so jest
 * checks them (`__tests__/payToJoin.test.ts`).
 *
 * A player who joins a game linked to a Squarespace product holds the spot for
 * `PAY_HOLD_MINUTES` (the server's `payment_hold_minutes()`); the server releases an unpaid hold
 * `PAY_RELEASE_GRACE_MS` after it runs out, so between the two the screen says it's checking.
 */
import type { PaymentHoldRow, PayHoldState } from '../types'
import { PAY_COPY } from '../constants/payCopy'
import { formatCents } from './price'

export const PAY_HOLD_MINUTES = 10
export const PAY_RELEASE_GRACE_MS = 2 * 60_000

/**
 * `deadline` is where this device's countdown ends (`holdDeadline`), so "Confirming your payment"
 * shows when the countdown reaches 0:00, not a few seconds before or after on a phone whose clock is off.
 */
export function holdState(hold: PaymentHoldRow | null | undefined, now: number, deadline?: number | null): PayHoldState {
  if (!hold) return 'none'
  if (hold.paid_at) return 'paid'
  // Left the game before paying: nothing to pay for (Dec 3 2026: the sheet offered Pay after leaving).
  if (hold.left_at) return 'none'
  if (hold.released_at) return 'released'
  return (deadline ?? Date.parse(hold.expires_at)) > now ? 'held' : 'checking'
}

/**
 * What the pay panel shows (Dec 3 2026). Once the player has opened the checkout for this hold, it
 * says "Payment pending" until the order shows up, never the Pay button again: Squarespace can take
 * a minute to list a new order, and a Pay button back on screen got people paying twice.
 */
export type PayPhase = 'none' | 'held' | 'pending' | 'paid' | 'released'
export function payPhase(state: PayHoldState, checkoutOpened: boolean): PayPhase {
  if (state === 'checking') return 'pending'
  if (state === 'held') return checkoutOpened ? 'pending' : 'held'
  return state
}

/** Milliseconds left on a hold, never below 0. */
export function holdMsLeft(hold: PaymentHoldRow | null | undefined, now: number): number {
  return hold ? Math.max(0, Date.parse(hold.expires_at) - now) : 0
}

/** A hold's length on the server's own clock (expires − held): `PAY_HOLD_MINUTES`. */
export function holdLengthMs(hold: Pick<PaymentHoldRow, 'held_at' | 'expires_at'>): number {
  const len = Date.parse(hold.expires_at) - Date.parse(hold.held_at)
  return Number.isFinite(len) && len > 0 ? len : PAY_HOLD_MINUTES * 60_000
}

/**
 * A hold whose start is this close to the device's clock (either way) counts as just made. Within
 * it, a phone clock a few seconds off and the time the read took can't be told apart, so the
 * countdown starts full.
 */
export const HOLD_FRESH_MS = 15_000

/**
 * Where a hold's countdown ends on this device's clock (Dec 6 2026). `expires_at` is the server's
 * clock, and a phone's can be seconds off: a hold just made showed 10:12 (phone behind) or 9:48
 * (ahead). Worked out once, when this device first sees the hold (`seenAt`), and kept for that hold
 * (`lib/payHoldDeadline`) so rereads and reloads don't move it. A hold just made counts its full
 * length from when it appeared, so the countdown starts at exactly 10:00 (the server waits
 * `PAY_RELEASE_GRACE_MS` past its own time, which covers the few seconds); an older one ends at the
 * server's time, and never more than its length from now.
 */
export function holdDeadline(hold: Pick<PaymentHoldRow, 'held_at' | 'expires_at'>, seenAt: number): number {
  const len = holdLengthMs(hold)
  if (Math.abs(seenAt - Date.parse(hold.held_at)) < HOLD_FRESH_MS) return seenAt + len
  return Math.min(Date.parse(hold.expires_at), seenAt + len)
}

/** Milliseconds the countdown shows: from the device deadline, never below 0 or above the hold's length. */
export function countdownMsLeft(deadline: number | null, now: number, lengthMs: number): number {
  return deadline == null ? 0 : Math.min(lengthMs, Math.max(0, deadline - now))
}

/**
 * When to redraw the countdown next: just after its shown second changes (it rounds up), so it
 * steps 10:00, 9:59, 9:58… on the second. A plain one-second interval started at any moment
 * drifted against it and now and then showed a second twice or skipped one.
 */
export function nextCountdownTick(msLeft: number): number {
  if (msLeft <= 0) return 1000
  const toNext = msLeft % 1000
  return (toNext > 0 ? toNext : 1000) + 15
}

/** "7:42", "0:09". */
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** True right after the viewer joined: the hold is new, so the pay sheet opens by itself. */
export function isFreshHold(hold: PaymentHoldRow | null | undefined, now: number): boolean {
  return !!hold && !hold.paid_at && !hold.released_at && !hold.left_at && now - Date.parse(hold.held_at) < 60_000
}

/**
 * Re-read the hold soon (Dec 3 2026): Join shows the player in at once, before the server has
 * saved them, so the read made then finds no hold yet and the pay sheet never opened. While the
 * player is in a linked game and the hold read doesn't show a live hold, keep checking for a while.
 */
export function needsHoldRecheck(isAttending: boolean, hold: PaymentHoldRow | null | undefined): boolean {
  return isAttending && (!hold || !!hold.left_at || !!hold.released_at)
}

/**
 * The footer while the player holds a spot they haven't paid for (Dec 3 2026): Join on a paid game
 * never says "you're in"; the footer says what's left to do. Null once paid, released or no hold.
 */
export function heldFooter(phase: PayPhase, priceCents: number | null, msLeft: number): { label: string; pending: boolean } | null {
  if (phase === 'pending') return { label: PAY_COPY.pending, pending: true }
  if (phase !== 'held' || priceCents == null) return null
  return { label: PAY_COPY.footerPay(formatCents(priceCents), formatCountdown(msLeft)), pending: false }
}

/** Join on a paid game waits for the server instead of showing the player in at once. */
export function showsJoinAtOnce(payLinked: boolean, hostOrCohost: boolean): boolean {
  return !payLinked || hostOrCohost
}

/** How often and for how long to look for the hold after joining. */
export const HOLD_RECHECK_MS = 1_500
export const HOLD_RECHECK_FOR_MS = 20_000

/** A plausible email for "Paid with a different email?" (the server checks it too). */
export function isEmailLike(value: string): boolean {
  const v = value.trim()
  return v.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
}
