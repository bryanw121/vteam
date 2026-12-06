// Its own file (Dec 5 2026): Settings → Payments and the event screen both use it, and a module
// both import moves into the first load (startup budget), where utils/payRefund must not go.

/** Credits that expire within 30 days get a note (Dec 5 2026): the server reminds at 30 and 7. */
export const CREDIT_SOON_DAYS = 30
export function creditExpiresSoon(expiresAt: string, now: number): boolean {
  const t = Date.parse(expiresAt)
  return Number.isFinite(t) && t - now <= CREDIT_SOON_DAYS * 86_400_000
}
