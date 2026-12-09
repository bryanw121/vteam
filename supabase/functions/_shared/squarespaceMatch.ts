/**
 * Pay to join with Squarespace (#448): which held spot each order item pays for. Pure, no Deno
 * globals and no URL imports, so the edge function and jest (`__tests__/squarespaceMatch.test.ts`)
 * run the same code.
 *
 * Matching (Dec 1 2026; seating is capped at the limit since Dec 3, admit_paid_player): an order item pays a player's spot when
 * the item's product (and date option, when the game is linked to one) is the game's linked
 * product, the order's email is the player's (their vteam email or one they entered), the order
 * was placed after they joined, and the item hasn't paid for anything before. The amount doesn't
 * matter (a discount code still counts) and neither does the timer running out (the server lets a
 * late payer back in even over the limit). One spot per unit bought, the oldest first. An item
 * with no joined player comes back unmatched and only goes on the host's list: nobody is seated
 * without joining in vteam (Dec 8 2026; record_payment_matches and the event_payment_holds guard).
 */

/** The parts of a Squarespace order this uses (Commerce Orders API). */
export type SqsOrder = {
  id: string
  orderNumber?: string
  createdOn: string
  customerEmail: string | null
  lineItems: SqsLineItem[]
}
export type SqsLineItem = {
  id: string
  productId: string | null
  variantId: string | null
  quantity: number
  unitPricePaid: { value: string; currency: string }
}

/**
 * A game linked to a store product. `spots`: 1 for the game's Individual pass, more for its Team
 * pass (Dec 5 2026), which pays only for a hold of that many spots. Missing means 1.
 */
export type PaymentLink = { eventId: string; productId: string; variantId: string | null; priceCents: number; spots?: number }

/**
 * A held spot waiting for payment. `emails`: the player's vteam email and any they entered.
 * `spots`: how many spots the hold covers (a team pass holds several). Missing means 1.
 */
export type PaymentHold = { id: string; eventId: string; emails: string[]; heldAt: string; expiresAt: string; spots?: number }

export type MatchResult = {
  matched: { holdId: string; orderId: string; lineItemId: string; amountCents: number }[]
  unmatched: { orderId: string; orderNumber: string | null; lineItemId: string; email: string | null; amountCents: number; productId: string | null; reason: UnmatchedReason }[]
}
export type UnmatchedReason = 'no-hold' | 'extra'

/** An order placed up to this long before the hold (clock skew) still counts. */
export const HOLD_EARLY_GRACE_MS = 60_000

/** Which pass of which game: the game and how many spots it covers (1 = Individual). */
function passKey(eventId: string, spots: number | undefined): string {
  return `${eventId}:${spots && spots > 1 ? spots : 1}`
}

/** "12.00" → 1200. Squarespace sends money as decimal strings. */
export function cents(value: string): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(n * 100) : NaN
}

/**
 * Emails compare without case or spaces. Gmail ignores dots before the @ (and googlemail.com is
 * gmail.com), so `j.park@gmail.com` and `jpark@gmail.com` are the same inbox; other providers may
 * not, so their dots count.
 */
export function normalizeEmail(email: string | null | undefined): string {
  const e = (email ?? '').trim().toLowerCase()
  const at = e.lastIndexOf('@')
  if (at < 1) return e
  let local = e.slice(0, at)
  let domain = e.slice(at + 1)
  if (domain === 'googlemail.com') domain = 'gmail.com'
  if (domain === 'gmail.com') local = local.replace(/\./g, '')
  return `${local}@${domain}`
}

/**
 * Match `orders` against open `holds`. `used`: order item keys (`orderId:lineItemId`) already
 * matched or reported, which are skipped so an item is never counted twice.
 */
export function matchOrders(
  orders: SqsOrder[],
  links: PaymentLink[],
  holds: PaymentHold[],
  used: ReadonlySet<string> = new Set(),
): MatchResult {
  const result: MatchResult = { matched: [], unmatched: [] }
  const open = holds
    .map(h => ({ ...h, emailSet: new Set(h.emails.map(normalizeEmail).filter(Boolean)), held: Date.parse(h.heldAt) }))
    .sort((a, b) => a.held - b.held)
  const taken = new Set<string>()

  for (const order of [...orders].sort((a, b) => Date.parse(a.createdOn) - Date.parse(b.createdOn))) {
    const placed = Date.parse(order.createdOn)
    const email = normalizeEmail(order.customerEmail)
    for (const item of order.lineItems) {
      const key = `${order.id}:${item.id}`
      if (used.has(key)) continue
      const itemLinks = links.filter(l => l.productId === item.productId && (l.variantId === null || l.variantId === item.variantId))
      if (!itemLinks.length) continue // not a product any game uses: none of vteam's business
      const paid = cents(item.unitPricePaid.value)
      const report = (reason: UnmatchedReason) =>
        result.unmatched.push({ orderId: order.id, orderNumber: order.orderNumber ?? null, lineItemId: item.id, email: order.customerEmail, amountCents: paid, productId: item.productId, reason })

      // A game's Individual pass pays a one-spot hold, its Team pass a team hold, never the other way.
      const passes = new Set(itemLinks.map(l => passKey(l.eventId, l.spots)))
      const inTime = open.filter(h => !taken.has(h.id) && passes.has(passKey(h.eventId, h.spots)) && h.emailSet.has(email) && placed >= h.held - HOLD_EARLY_GRACE_MS)

      let units = Math.max(1, Math.floor(item.quantity))
      for (const h of inTime) {
        if (!units) break
        taken.add(h.id)
        result.matched.push({ holdId: h.id, orderId: order.id, lineItemId: item.id, amountCents: paid })
        units--
      }
      if (units > 0) report(inTime.length ? 'extra' : 'no-hold')
    }
  }
  return result
}
