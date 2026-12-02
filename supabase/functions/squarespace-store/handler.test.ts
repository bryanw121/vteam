import assert from 'node:assert/strict'
import { createHandler, SQS_PRODUCTS_URL, SQS_WEBSITE_URL } from './handler.ts'
import { SQS_ORDERS_URL } from '../squarespace-sync/handler.ts'
import { SQS_TRANSACTIONS_URL } from '../_shared/squarespaceRefunds.ts'
import { fakeSupabase, quietly, stubFetch, testDeps, webhookRequest } from '../_shared/testing.ts'

const KEY = 'sqs-test-key-0123456789abcdef'
const STORE = '22222222-2222-4222-8222-222222222222'
const JWT = { Authorization: 'Bearer user-jwt' }

function setup(opts: { site?: number; orders?: number; tx?: number; products?: number; owner?: string; clubOwner?: boolean; user?: boolean } = {}) {
  const db = fakeSupabase({
    user: opts.user === false ? null : { id: 'u1' },
    rpc: { check_rate_limit: { data: true }, save_payment_store: { data: STORE }, payment_store_key: { data: KEY }, set_payment_store_refunds: { data: null } },
    results: {
      'club_members.select': { data: opts.clubOwner ? [{ user_id: 'u1' }] : [] },
      'payment_stores.select': { data: { owner_id: opts.owner ?? 'u1', club_id: 'club-1' } },
    },
  })
  const net = stubFetch([
    { url: SQS_WEBSITE_URL, respond: () => opts.site ? new Response('', { status: opts.site }) : Response.json({ title: 'Austin Sand Club', url: 'https://www.austinsandclub.com' }) },
    { url: `${SQS_ORDERS_URL}?`, respond: () => opts.orders ? new Response('', { status: opts.orders }) : Response.json({ result: [], pagination: { hasNextPage: false } }) },
    { url: (u) => u.startsWith(SQS_TRANSACTIONS_URL), respond: () => opts.tx ? new Response('', { status: opts.tx }) : Response.json({ documents: [] }) },
    {
      url: (u) => u.startsWith(SQS_PRODUCTS_URL),
      respond: () => opts.products ? new Response('', { status: opts.products }) : Response.json({
        products: [
          { id: 'p1', name: 'Thursday drop-in', url: 'https://www.austinsandclub.com/shop/thursday', pricing: { basePrice: { value: '12.00' } }, variants: [] },
          { id: 'p2', name: 'Winter league', url: 'https://x/league', variants: [{ id: 'v1', attributes: { Date: 'Dec 8' }, pricing: { basePrice: { value: '80.00' }, onSale: true, salePrice: { value: '70.00' } } }] },
          { id: 'p3', name: 'Hidden', isVisible: false },
        ],
        pagination: { hasNextPage: false },
      }),
    },
  ])
  const handler = createHandler(testDeps({ db, net }))
  const run = async (body: unknown) => (await quietly(() => handler(webhookRequest(body, JWT)))).result
  return { db, net, run }
}

Deno.test('connect: checks the key, keeps it in Vault, answers the store name', async () => {
  const { db, net, run } = setup()
  const res = await run({ action: 'connect', key: KEY })
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { storeId: STORE, name: 'Austin Sand Club', domain: 'www.austinsandclub.com', canReadRefunds: true })
  assert.equal(net.calls.length, 3)
  assert.deepEqual(db.rpcCalls.find((c) => c.fn === 'set_payment_store_refunds')?.args, { p_store_id: STORE, p_can_read: true })
  const saved = db.rpcCalls.find((c) => c.fn === 'save_payment_store')
  assert.deepEqual(saved?.args, { p_owner: 'u1', p_club: null, p_name: 'Austin Sand Club', p_domain: 'www.austinsandclub.com', p_key: KEY })
})

Deno.test('connect: Transactions is optional; without it the store still connects', async () => {
  const { db, run } = setup({ tx: 403 })
  const res = await run({ action: 'connect', key: KEY })
  assert.equal(res.status, 200)
  assert.equal((await res.json()).canReadRefunds, false)
  assert.deepEqual(db.rpcCalls.find((c) => c.fn === 'set_payment_store_refunds')?.args, { p_store_id: STORE, p_can_read: false })
})

Deno.test('connect: names what is wrong with the key, and saves nothing', async () => {
  for (const [o, err] of [[{ site: 401 }, 'key'], [{ orders: 403 }, 'orders']] as const) {
    const { db, run } = setup(o)
    const res = await run({ action: 'connect', key: KEY })
    assert.equal(res.status, 400)
    assert.equal((await res.json()).error, err)
    assert.ok(!db.rpcCalls.some((c) => c.fn === 'save_payment_store'))
  }
  assert.equal((await setup().run({ action: 'connect', key: 'short' })).status, 400)
})

Deno.test('connect: a club store needs a club owner; signed out is refused', async () => {
  assert.equal((await setup().run({ action: 'connect', key: KEY, clubId: 'club-1' })).status, 403)
  assert.equal((await setup({ clubOwner: true }).run({ action: 'connect', key: KEY, clubId: 'club-1' })).status, 200)
  assert.equal((await setup({ user: false }).run({ action: 'connect', key: KEY })).status, 401)
})

Deno.test('products: lists visible products with prices in cents, sale price first', async () => {
  const res = await setup().run({ action: 'products', storeId: STORE })
  assert.equal(res.status, 200)
  const { products } = await res.json()
  assert.deepEqual(products.map((p: { id: string; priceCents: number }) => [p.id, p.priceCents]), [['p1', 1200], ['p2', 7000]])
  assert.deepEqual(products[1].variants, [{ id: 'v1', label: 'Dec 8', priceCents: 7000 }])
})

Deno.test('products: only the store owner or its club owner, and a missing permission is named', async () => {
  assert.equal((await setup({ owner: 'someone' }).run({ action: 'products', storeId: STORE })).status, 403)
  assert.equal((await setup({ owner: 'someone', clubOwner: true }).run({ action: 'products', storeId: STORE })).status, 200)
  const res = await setup({ products: 403 }).run({ action: 'products', storeId: STORE })
  assert.equal((await res.json()).error, 'products')
})
