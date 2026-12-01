/**
 * Pay to join with Squarespace (#448): which held spot each order item pays for. Pure, no Deno
 * globals and no URL imports, so the edge function and jest (`__tests__/squarespaceMatch.test.ts`)
 * run the same code.
 *
 * An order item pays a held spot only when everything lines up: the item's product (and date
 * option, when the game is linked to one) is the game's linked product, the price paid is the
 * game's price, the order's email is the player's (their vteam email or one they entered), the
 * order was placed while the spot was held, and the item hasn't paid for anything before. One spot
 * per unit bought, the oldest hold first. Anything else is never guessed: it comes back unmatched
 * with the reason, for the host's Not matched list.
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
  matched: { holdId: string; orderId: string; lineItemId: string }[]
  unmatched: { orderId: string; lineItemId: string; email: string | null; amountCents: number; productId: string | null; reason: UnmatchedReason }[]
}
export type UnmatchedReason = 'no-hold' | 'amount' | 'late' | 'extra'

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
    .map(h => ({ ...h, emailSet: new Set(h.emails.map(normalizeEmail).filter(Boolean)), held: Date.parse(h.heldAt), expires: Date.parse(h.expiresAt) }))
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
        result.unmatched.push({ orderId: order.id, lineItemId: item.id, email: order.customerEmail, amountCents: paid, productId: item.productId, reason })

      const priced = itemLinks.filter(l => l.priceCents === paid)
      if (!priced.length) { report('amount'); continue }
      const events = new Set(priced.map(l => l.eventId))
      const mine = open.filter(h => !taken.has(h.id) && events.has(h.eventId) && h.emailSet.has(email))
      const inTime = mine.filter(h => placed >= h.held - HOLD_EARLY_GRACE_MS && placed <= h.expires)

      let units = Math.max(1, Math.floor(item.quantity))
      for (const h of inTime) {
        if (!units) break
        taken.add(h.id)
        result.matched.push({ holdId: h.id, orderId: order.id, lineItemId: item.id })
        units--
      }
      if (units > 0) report(inTime.length ? 'extra' : mine.length ? 'late' : 'no-hold')
    }
  }
  return result
}
