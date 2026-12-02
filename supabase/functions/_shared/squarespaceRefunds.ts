/**
 * Refunds made in Squarespace (#454). Squarespace has no refund endpoint for vteam to call, but
 * its Transactions API (a key with Transactions: Read only) reports refunds made through
 * Squarespace. This turns its documents into { orderId, refundedCents } per order, for
 * `record_payment_refunds()`. Refunds made straight in Stripe or PayPal don't appear there.
 */
import { cents } from './squarespaceMatch.ts'

export const SQS_TRANSACTIONS_URL = 'https://api.squarespace.com/1.0/commerce/transactions'

type Money = { value?: string }
export type SqsTransaction = {
  salesOrderId?: string | null
  voided?: boolean
  payments?: { refundedAmount?: Money; refunds?: { amount?: Money }[] }[]
}
const money = (m?: Money) => {
  const c = m?.value ? cents(m.value) : 0
  return Number.isFinite(c) && c > 0 ? c : 0
}

export type OrderRefund = { orderId: string; refundedCents: number }

/** Total refunded per order; orders with nothing refunded are left out. */
export function refundsByOrder(docs: SqsTransaction[]): OrderRefund[] {
  const total = new Map<string, number>()
  for (const d of docs) {
    if (!d.salesOrderId) continue
    let refunded = 0
    for (const p of d.payments ?? []) {
      const fromTotal = money(p.refundedAmount)
      const fromList = (p.refunds ?? []).reduce((s, r) => s + money(r.amount), 0)
      refunded += Math.max(fromTotal, fromList)
    }
    if (refunded > 0) total.set(d.salesOrderId, (total.get(d.salesOrderId) ?? 0) + refunded)
  }
  return [...total].map(([orderId, refundedCents]) => ({ orderId, refundedCents }))
}

/** Transactions changed since `since` (an hour earlier, for clock skew), up to 10 pages. */
export async function fetchRefunds(
  fetcher: (url: string, init?: RequestInit) => Promise<Response>, key: string, userAgent: string, since: string, now: number,
): Promise<OrderRefund[]> {
  const after = new Date(Date.parse(since) - 3600_000).toISOString()
  const before = new Date(now).toISOString()
  const docs: SqsTransaction[] = []
  let url = `${SQS_TRANSACTIONS_URL}?modifiedAfter=${encodeURIComponent(after)}&modifiedBefore=${encodeURIComponent(before)}`
  for (let page = 0; page < 10; page++) {
    const res = await fetcher(url, { headers: { Authorization: `Bearer ${key}`, 'User-Agent': userAgent } })
    if (!res.ok) throw new Error(`squarespace transactions ${res.status}`)
    const body = await res.json() as { documents?: SqsTransaction[]; pagination?: { hasNextPage?: boolean; nextPageCursor?: string } }
    docs.push(...(body.documents ?? []))
    if (!body.pagination?.hasNextPage || !body.pagination.nextPageCursor) break
    url = `${SQS_TRANSACTIONS_URL}?cursor=${encodeURIComponent(body.pagination.nextPageCursor)}`
  }
  return refundsByOrder(docs)
}
