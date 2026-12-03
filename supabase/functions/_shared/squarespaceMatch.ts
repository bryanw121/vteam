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
 * with no joined player comes back unmatched; the server still lets its buyer in when the email
 * is a vteam account and the product is one upcoming game, else it goes to the host.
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

/** A game linked to a store product. */
export type PaymentLink = { eventId: string; productId: string; variantId: string | null; priceCents: number }

/** A held spot waiting for payment. `emails`: the player's vteam email and any they entered. */
export type PaymentHold = { id: string; eventId: string; emails: string[]; heldAt: string; expiresAt: string }

export type MatchResult = {
  matched: { holdId: string; orderId: string; lineItemId: string; amountCents: number }[]
  unmatched: { orderId: string; orderNumber: string | null; lineItemId: string; email: string | null; amountCents: number; productId: string | null; reason: UnmatchedReason }[]
}
export type UnmatchedReason = 'no-hold' | 'extra'

/** An order placed up to this long before the hold (clock skew) still counts. */
export const HOLD_EARLY_GRACE_MS = 60_000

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

      const events = new Set(itemLinks.map(l => l.eventId))
      const inTime = open.filter(h => !taken.has(h.id) && events.has(h.eventId) && h.emailSet.has(email) && placed >= h.held - HOLD_EARLY_GRACE_MS)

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
