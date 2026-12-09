/**
 * Edge Function: squarespace-sync (#448)
 *
 * Reads connected Squarespace stores' recent orders and marks held spots paid. Matching rules:
 * `_shared/squarespaceMatch.ts`; writes: `record_payment_matches()`, one call per store.
 *
 * Two callers:
 *   - pg_cron `payment-holds`, every minute while any hold is open (and every 10 minutes for a
 *     store with an upcoming linked game, to list orders paid without joining for the host; nobody is seated from them), with the
 *     database's own secret in `x-cron-secret` (compared with payment_cron_secret()) and body
 *     `{}`. The service-role bearer works too.
 *   - The app's "Check again" / coming back from Squarespace, with the player's JWT and
 *     `{ eventId }`: only that game's store, and only if the caller has an unpaid hold there
 *     (12 a minute per player).
 *
 * Keys are read from Vault through `payment_store_key()` and never leave this function. Nothing
 * from an order is kept except what the host needs for a payment nobody matched.
 *
 * When the store's key can read Transactions (optional), refunds made in Squarespace are read too
 * and handed to `record_payment_refunds()` (`_shared/squarespaceRefunds.ts`).
 *
 * Responses: 200 { stores, marked, refunded }, 400 bad body, 401 not signed in, 404 no unpaid hold on that
 * game, 429 too many checks, 500 database trouble. A store Squarespace refuses is skipped (its
 * error is logged) so one bad key never blocks the others.
 */

import type { Deps } from '../_shared/deps.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { fetchRefunds } from '../_shared/squarespaceRefunds.ts'
import { matchOrders, type PaymentHold, type PaymentLink, type SqsOrder } from '../_shared/squarespaceMatch.ts'

export const SQS_ORDERS_URL = 'https://api.squarespace.com/1.0/commerce/orders'
/** Squarespace asks every caller to identify itself. */
export const SQS_USER_AGENT = 'vteam-payments/1.0 (https://vteamvolleyball.com)'
const MAX_PAGES = 10

type Work = { storeId: string; since: string | null; links: PaymentLink[]; holds: PaymentHold[]; used: string[]; refundsSince?: string | null }

/** Orders changed since `since` (an hour earlier, for clock skew), every page up to MAX_PAGES. */
export async function fetchOrders(deps: Deps, key: string, since: string): Promise<SqsOrder[]> {
  const after = new Date(Date.parse(since) - 3600_000).toISOString()
  const before = new Date(deps.now()).toISOString()
  const orders: SqsOrder[] = []
  let url = `${SQS_ORDERS_URL}?modifiedAfter=${encodeURIComponent(after)}&modifiedBefore=${encodeURIComponent(before)}`
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await deps.fetch(url, { headers: { Authorization: `Bearer ${key}`, 'User-Agent': SQS_USER_AGENT } })
    if (!res.ok) throw new Error(`squarespace orders ${res.status}`)
    const body = await res.json() as { result?: SqsOrder[]; pagination?: { hasNextPage?: boolean; nextPageCursor?: string } }
    orders.push(...(body.result ?? []))
    if (!body.pagination?.hasNextPage || !body.pagination.nextPageCursor) break
    url = `${SQS_ORDERS_URL}?cursor=${encodeURIComponent(body.pagination.nextPageCursor)}`
  }
  return orders
}

/** Compares without stopping at the first difference. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export function createHandler(deps: Deps) {
  return async (req: Request): Promise<Response> => {
    const cors = corsHeaders(req, deps.env)
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    if (req.method !== 'POST') return json(405, { error: 'method not allowed' })

    let body: { eventId?: unknown }
    try { body = (await req.json()) ?? {} } catch { return json(400, { error: 'invalid JSON' }) }
    const eventId = typeof body.eventId === 'string' && /^[0-9a-f-]{36}$/i.test(body.eventId) ? body.eventId : null
    if (body.eventId !== undefined && !eventId) return json(400, { error: 'eventId must be a uuid' })

    const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const cronSecret = req.headers.get('x-cron-secret') ?? ''

    let db
    try { db = deps.getClient() } catch { return json(500, { error: 'not configured' }) }

    // The timer: the database's own secret (payment_cron_secret), or the service role.
    let service = !!bearer && bearer === deps.env('SUPABASE_SERVICE_ROLE_KEY')
    if (!service && cronSecret) {
      const { data: expected } = await db.rpc('payment_cron_secret')
      if (typeof expected !== 'string' || expected.length < 32 || !sameText(cronSecret, expected)) return json(401, { error: 'not allowed' })
      service = true
    }

    if (!service) {
      if (!eventId) return json(401, { error: 'sign in required' })
      const { data: auth } = await db.auth.getUser(bearer)
      const user = auth?.user
      if (!user) return json(401, { error: 'sign in required' })
      const limited = await db.rpc('check_rate_limit', { p_key: `paycheck:${user.id}`, p_max: 12, p_window_seconds: 60 })
      if (limited.data === false) return json(429, { error: 'too many checks' })
      const mine = await db.from('event_payment_holds').select('id').eq('event_id', eventId).eq('user_id', user.id)
      const rows = (mine.data ?? []) as { id: string }[]
      if (mine.error || !rows.length) return json(404, { error: 'no payment waiting for this game' })
    }

    const { data: work, error } = await db.rpc('payment_sync_work', eventId ? { p_event_id: eventId } : {})
    if (error) return json(500, { error: 'could not read holds' })

    let marked = 0
    let refunded = 0
    let stores = 0
    for (const w of (work ?? []) as Work[]) {
      if (!w.since) continue
      try {
        const { data: key } = await db.rpc('payment_store_key', { p_store_id: w.storeId })
        if (typeof key !== 'string' || !key) continue
        const orders = await fetchOrders(deps, key, w.since)
        const result = matchOrders(orders, w.links, w.holds, new Set(w.used))
        const saved = await db.rpc('record_payment_matches', { p_store_id: w.storeId, p_matched: result.matched, p_unmatched: result.unmatched })
        if (saved.error) throw new Error(saved.error.message)
        marked += typeof saved.data === 'number' ? saved.data : 0
        stores++
        // Refunds made in Squarespace, when the key may read Transactions. Its own try: a key
        // that lost the permission still marks payments.
        if (w.refundsSince) {
          try {
            const refunds = await fetchRefunds(deps.fetch, key, SQS_USER_AGENT, w.refundsSince, deps.now())
            const done = await db.rpc('record_payment_refunds', { p_store_id: w.storeId, p_refunds: refunds })
            if (done.error) throw new Error(done.error.message)
            refunded += typeof done.data === 'number' ? done.data : 0
          } catch (e) {
            console.error(`squarespace-sync: refunds for store ${w.storeId}: ${e instanceof Error ? e.message : String(e)}`)
          }
        }
      } catch (e) {
        console.error(`squarespace-sync: store ${w.storeId}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    return json(200, { stores, marked, refunded })
  }
}
