/**
 * Edge Function: squarespace-store (#448)
 *
 * The host side of a Squarespace store, called by a signed-in host (gateway verifies the JWT):
 *   { action: 'connect', key, clubId? } checks the key with Squarespace (site info, then a
 *     one-minute orders read so a key without the Orders permission is refused now, not at the
 *     first payment), stores it in Vault through `save_payment_store()` and answers
 *     { storeId, name, domain, canReadRefunds }. canReadRefunds: the key also has the optional
 *     Transactions (Read only) permission, so refunds made in Squarespace reach vteam on their
 *     own; without it everything else works. A club store needs the caller to own the club. 10 an hour.
 *   { action: 'products', storeId } lists the store's products for the host form's picker:
 *     [{ id, name, url, priceCents, variants: [{ id, label, priceCents }] }]. 60 a minute.
 *
 * The key is never sent back. Errors name what to fix: 'key' (Squarespace refused it),
 * 'orders' (the key lacks the Orders permission), 'products' (lacks Products).
 */

import type { Deps } from '../_shared/deps.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { cents } from '../_shared/squarespaceMatch.ts'
import { SQS_ORDERS_URL, SQS_USER_AGENT } from '../squarespace-sync/handler.ts'
import { SQS_TRANSACTIONS_URL } from '../_shared/squarespaceRefunds.ts'

export const SQS_WEBSITE_URL = 'https://api.squarespace.com/1.0/authorization/website'
export const SQS_PRODUCTS_URL = 'https://api.squarespace.com/v2/commerce/products'

type SqsMoney = { value?: string }
type SqsVariant = { id: string; attributes?: Record<string, string>; pricing?: { basePrice?: SqsMoney; onSale?: boolean; salePrice?: SqsMoney } }
type SqsProduct = { id: string; name?: string; url?: string; isVisible?: boolean; pricing?: SqsVariant['pricing']; variants?: SqsVariant[] }

const price = (p?: SqsVariant['pricing']) => {
  const v = p?.onSale && p.salePrice?.value ? p.salePrice.value : p?.basePrice?.value
  return v ? cents(v) : null
}

/** Squarespace's products, trimmed to what the picker shows. Hidden products are left out. */
export function productList(products: SqsProduct[]) {
  return products.filter((p) => p.isVisible !== false).map((p) => {
    const variants = (p.variants ?? []).map((v) => ({
      id: v.id,
      label: Object.values(v.attributes ?? {}).join(' · ') || null,
      priceCents: price(v.pricing),
    }))
    return { id: p.id, name: p.name ?? 'Untitled', url: p.url ?? null, priceCents: price(p.pricing) ?? variants[0]?.priceCents ?? null, variants }
  })
}

export function createHandler(deps: Deps) {
  return async (req: Request): Promise<Response> => {
    const cors = corsHeaders(req, deps.env)
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    if (req.method !== 'POST') return json(405, { error: 'method not allowed' })

    let body: { action?: unknown; key?: unknown; clubId?: unknown; storeId?: unknown }
    try { body = (await req.json()) ?? {} } catch { return json(400, { error: 'invalid JSON' }) }

    let db
    try { db = deps.getClient() } catch { return json(500, { error: 'not configured' }) }
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: auth } = await db.auth.getUser(jwt)
    const user = auth?.user
    if (!user) return json(401, { error: 'sign in required' })

    const sqs = (url: string, key: string) =>
      deps.fetch(url, { headers: { Authorization: `Bearer ${key}`, 'User-Agent': SQS_USER_AGENT } })

    if (body.action === 'connect') {
      const key = typeof body.key === 'string' ? body.key.trim() : ''
      if (key.length < 20 || key.length > 200 || /\s/.test(key)) return json(400, { error: 'key' })
      const clubId = typeof body.clubId === 'string' ? body.clubId : null
      const limited = await db.rpc('check_rate_limit', { p_key: `paystore:${user.id}`, p_max: 10, p_window_seconds: 3600 })
      if (limited.data === false) return json(429, { error: 'too many tries' })
      if (clubId) {
        const owner = await db.from('club_members').select('user_id').eq('club_id', clubId).eq('user_id', user.id).eq('role', 'owner')
        if (owner.error || !((owner.data ?? []) as unknown[]).length) return json(403, { error: 'club owners only' })
      }
      const site = await sqs(SQS_WEBSITE_URL, key)
      if (!site.ok) return json(400, { error: 'key' })
      const info = await site.json() as { title?: string; url?: string }
      const now = deps.now()
      const probe = await sqs(`${SQS_ORDERS_URL}?modifiedAfter=${encodeURIComponent(new Date(now - 60_000).toISOString())}&modifiedBefore=${encodeURIComponent(new Date(now).toISOString())}`, key)
      if (!probe.ok) return json(400, { error: 'orders' })
      let domain = ''
      try { domain = new URL(info.url ?? '').hostname } catch { /* keep empty */ }
      const name = (info.title ?? domain ?? 'Squarespace store').slice(0, 80) || 'Squarespace store'
      const saved = await db.rpc('save_payment_store', { p_owner: user.id, p_club: clubId, p_name: name, p_domain: domain, p_key: key })
      if (saved.error || typeof saved.data !== 'string') return json(500, { error: 'could not save' })
      // Optional: Transactions (Read only) lets refunds made in Squarespace close out on their own.
      const tx = await sqs(`${SQS_TRANSACTIONS_URL}?modifiedAfter=${encodeURIComponent(new Date(now - 60_000).toISOString())}&modifiedBefore=${encodeURIComponent(new Date(now).toISOString())}`, key)
      const canReadRefunds = tx.ok
      await db.rpc('set_payment_store_refunds', { p_store_id: saved.data, p_can_read: canReadRefunds })
      return json(200, { storeId: saved.data, name, domain, canReadRefunds })
    }

    if (body.action === 'products') {
      const storeId = typeof body.storeId === 'string' ? body.storeId : ''
      if (!/^[0-9a-f-]{36}$/i.test(storeId)) return json(400, { error: 'storeId must be a uuid' })
      const limited = await db.rpc('check_rate_limit', { p_key: `payproducts:${user.id}`, p_max: 60, p_window_seconds: 60 })
      if (limited.data === false) return json(429, { error: 'too many tries' })
      const store = await db.from('payment_stores').select('owner_id, club_id').eq('id', storeId).maybeSingle()
      const row = store.data as { owner_id: string; club_id: string | null } | null
      if (!row) return json(404, { error: 'no such store' })
      if (row.owner_id !== user.id) {
        const owner = row.club_id
          ? await db.from('club_members').select('user_id').eq('club_id', row.club_id).eq('user_id', user.id).eq('role', 'owner')
          : { data: [] }
        if (!((owner.data ?? []) as unknown[]).length) return json(403, { error: 'not your store' })
      }
      const { data: key } = await db.rpc('payment_store_key', { p_store_id: storeId })
      if (typeof key !== 'string') return json(404, { error: 'no such store' })
      const products: SqsProduct[] = []
      let url = SQS_PRODUCTS_URL
      for (let page = 0; page < 5; page++) {
        const res = await sqs(url, key)
        if (!res.ok) return json(400, { error: 'products' })
        const b = await res.json() as { products?: SqsProduct[]; pagination?: { hasNextPage?: boolean; nextPageCursor?: string } }
        products.push(...(b.products ?? []))
        if (!b.pagination?.hasNextPage || !b.pagination.nextPageCursor) break
        url = `${SQS_PRODUCTS_URL}?cursor=${encodeURIComponent(b.pagination.nextPageCursor)}`
      }
      return json(200, { products: productList(products) })
    }

    return json(400, { error: 'unknown action' })
  }
}
