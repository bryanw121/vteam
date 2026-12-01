/**
 * Pay to join with Squarespace (#448): the rules the player's screens follow. Pure, so jest
 * checks them (`__tests__/payToJoin.test.ts`).
 *
 * A player who joins a game linked to a Squarespace product holds the spot for
 * `PAY_HOLD_MINUTES` (the server's `payment_hold_minutes()`); the server releases an unpaid hold
 * `PAY_RELEASE_GRACE_MS` after it runs out, so between the two the screen says it's checking.
 */
import type { PaymentHoldRow, PayHoldState } from '../types'

export const PAY_HOLD_MINUTES = 10
export const PAY_RELEASE_GRACE_MS = 2 * 60_000
/** Banners at these many minutes left. */
export const PAY_REMINDER_MINUTES = [5, 1] as const

export function holdState(hold: PaymentHoldRow | null | undefined, now: number): PayHoldState {
  if (!hold) return 'none'
  if (hold.paid_at) return 'paid'
  if (hold.released_at) return 'released'
  return Date.parse(hold.expires_at) > now ? 'held' : 'checking'
}

/** Milliseconds left on a hold, never below 0. */
export function holdMsLeft(hold: PaymentHoldRow | null | undefined, now: number): number {
  return hold ? Math.max(0, Date.parse(hold.expires_at) - now) : 0
}

/** "7:42", "0:09". */
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** "$12", "$12.50". */
export function formatCents(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`
}

/** When each reminder is due, in ms from `now`; reminders already past are left out. */
export function reminderDelays(expiresAt: string, now: number): { minutes: number; inMs: number }[] {
  const end = Date.parse(expiresAt)
  return PAY_REMINDER_MINUTES
    .map(minutes => ({ minutes, inMs: end - minutes * 60_000 - now }))
    .filter(r => r.inMs > 0)
}

/** True right after the viewer joined: the hold is new, so the pay sheet opens by itself. */
export function isFreshHold(hold: PaymentHoldRow | null | undefined, now: number): boolean {
  return !!hold && !hold.paid_at && !hold.released_at && now - Date.parse(hold.held_at) < 60_000
}

/** A plausible email for "Paid with a different email?" (the server checks it too). */
export function isEmailLike(value: string): boolean {
  const v = value.trim()
  return v.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
}
