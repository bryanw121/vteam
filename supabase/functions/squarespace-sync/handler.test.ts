import assert from 'node:assert/strict'
import { createHandler, SQS_ORDERS_URL, SQS_USER_AGENT } from './handler.ts'
import { refundsByOrder, SQS_TRANSACTIONS_URL } from '../_shared/squarespaceRefunds.ts'
import { fakeSupabase, NOW, quietly, stubFetch, testDeps, webhookRequest } from '../_shared/testing.ts'

const EVENT = '11111111-1111-4111-8111-111111111111'
const CRON = 'c'.repeat(64)
const at = (min: number) => new Date(NOW + min * 60_000).toISOString()

const work = [{
  storeId: 'store-1',
  since: at(-5),
  links: [{ eventId: EVENT, productId: 'drop-in', variantId: null, priceCents: 1200 }],
  holds: [{ id: 'hold-1', eventId: EVENT, emails: ['bryan@example.com'], heldAt: at(-4), expiresAt: at(6) }],
  used: [],
}]

const order = (id: string, email: string, min: number) => ({
  id, createdOn: at(min), customerEmail: email,
  lineItems: [{ id: `${id}-li`, productId: 'drop-in', variantId: null, quantity: 1, unitPricePaid: { value: '12.00', currency: 'USD' } }],
})

function setup(opts: { pages?: unknown[]; status?: number; user?: { id: string } | null; holds?: unknown[]; limited?: boolean; refundsSince?: string; transactions?: unknown; txStatus?: number } = {}) {
  const db = fakeSupabase({
    rpc: {
      payment_sync_work: { data: opts.refundsSince ? [{ ...work[0], refundsSince: opts.refundsSince }] : work },
      record_payment_refunds: { data: 1 },
      payment_store_key: { data: 'sqs-key' },
      record_payment_matches: { data: 1 },
      check_rate_limit: { data: !opts.limited },
      payment_cron_secret: { data: CRON },
    },
    results: { 'event_payment_holds.select': { data: opts.holds ?? [{ id: 'hold-1' }] } },
    user: opts.user ?? null,
  })
  const pages = opts.pages ?? [{ result: [order('o1', 'Bryan@Example.com', -2)], pagination: { hasNextPage: false } }]
  const net = stubFetch([{
    url: (u) => u.startsWith(SQS_ORDERS_URL),
    respond: (_c, i) => opts.status ? new Response('no', { status: opts.status }) : Response.json(pages[i]),
  }, {
    url: (u) => u.startsWith(SQS_TRANSACTIONS_URL),
    respond: () => opts.txStatus ? new Response('no', { status: opts.txStatus }) : Response.json(opts.transactions ?? { documents: [] }),
  }])
  const handler = createHandler(testDeps({ db, net }))
  const run = async (body: unknown = {}, headers?: Record<string, string>) =>
    (await quietly(() => handler(webhookRequest(body, headers)))).result
  return { db, net, run }
}

Deno.test('cron run: reads orders with the store key and records the match', async () => {
  const { db, net, run } = setup()
  const res = await run()
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { stores: 1, marked: 1, refunded: 0 })
  const call = net.calls[0]
  const headers = call.init?.headers as Record<string, string>
  assert.equal(headers.Authorization, 'Bearer sqs-key')
  assert.equal(headers['User-Agent'], SQS_USER_AGENT)
  assert.match(call.url, /modifiedAfter=2026-11-04T10%3A55/)
  const saved = db.rpcCalls.find((c) => c.fn === 'record_payment_matches')
  assert.deepEqual(saved?.args?.p_matched, [{ holdId: 'hold-1', orderId: 'o1', lineItemId: 'o1-li', amountCents: 1200 }])
  assert.deepEqual(saved?.args?.p_unmatched, [])
})

Deno.test('follows the cursor across pages', async () => {
  const { net, db, run } = setup({
    pages: [
      { result: [order('o0', 'other@example.com', -3)], pagination: { hasNextPage: true, nextPageCursor: 'c2' } },
      { result: [order('o1', 'bryan@example.com', -2)], pagination: { hasNextPage: false } },
    ],
  })
  assert.equal((await run()).status, 200)
  assert.equal(net.calls.length, 2)
  assert.equal(net.calls[1].url, `${SQS_ORDERS_URL}?cursor=c2`)
  const saved = db.rpcCalls.find((c) => c.fn === 'record_payment_matches')
  assert.equal((saved?.args?.p_unmatched as unknown[]).length, 1)
})

Deno.test('a store Squarespace refuses is skipped, not fatal', async () => {
  const { db, run } = setup({ status: 401 })
  const res = await run()
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { stores: 0, marked: 0, refunded: 0 })
  assert.ok(!db.rpcCalls.some((c) => c.fn === 'record_payment_matches'))
})

Deno.test('a player check needs a signed-in player with a hold on that game', async () => {
  assert.equal((await setup().run({ eventId: EVENT }, { Authorization: 'Bearer user-jwt' })).status, 401)
  assert.equal((await setup().run({}, { Authorization: 'Bearer user-jwt' })).status, 401)
  assert.equal((await setup({ user: { id: 'u1' }, holds: [] }).run({ eventId: EVENT }, { Authorization: 'Bearer user-jwt' })).status, 404)
  assert.equal((await setup({ user: { id: 'u1' }, limited: true }).run({ eventId: EVENT }, { Authorization: 'Bearer user-jwt' })).status, 429)
  const ok = setup({ user: { id: 'u1' } })
  const res = await ok.run({ eventId: EVENT }, { Authorization: 'Bearer user-jwt' })
  assert.equal(res.status, 200)
  assert.deepEqual(ok.db.rpcCalls.find((c) => c.fn === 'payment_sync_work')?.args, { p_event_id: EVENT })
})

Deno.test('rejects a bad body', async () => {
  const { run } = setup()
  assert.equal((await run('{nope')).status, 400)
  assert.equal((await run({ eventId: 'x' })).status, 400)
})

Deno.test("the timer's own secret works; a wrong one is refused", async () => {
  assert.equal((await setup().run({}, { 'x-cron-secret': CRON })).status, 200)
  assert.equal((await setup().run({}, { 'x-cron-secret': 'd'.repeat(64) })).status, 401)
})

Deno.test('refunds: a store without the Transactions permission is never asked', async () => {
  const { net, db, run } = setup()
  await run()
  assert.ok(!net.calls.some((c) => c.url.startsWith(SQS_TRANSACTIONS_URL)))
  assert.ok(!db.rpcCalls.some((c) => c.fn === 'record_payment_refunds'))
})

Deno.test('refunds: read from Transactions and recorded per order', async () => {
  const { net, db, run } = setup({
    refundsSince: at(-30),
    transactions: { documents: [
      { salesOrderId: 'o9', payments: [{ refundedAmount: { value: '12.00' }, refunds: [{ amount: { value: '12.00' } }] }] },
      { salesOrderId: 'o8', payments: [{ refundedAmount: { value: '0.00' } }] },
    ] },
  })
  const res = await run()
  assert.deepEqual(await res.json(), { stores: 1, marked: 1, refunded: 1 })
  const call = net.calls.find((c) => c.url.startsWith(SQS_TRANSACTIONS_URL))
  assert.equal((call?.init?.headers as Record<string, string>).Authorization, 'Bearer sqs-key')
  assert.match(call!.url, /modifiedAfter=2026-11-04T10%3A30/)
  assert.deepEqual(db.rpcCalls.find((c) => c.fn === 'record_payment_refunds')?.args, { p_store_id: 'store-1', p_refunds: [{ orderId: 'o9', refundedCents: 1200 }] })
})

Deno.test('refunds: a key that lost the permission still marks payments', async () => {
  const { db, run } = setup({ refundsSince: at(-30), txStatus: 403 })
  const res = await run()
  assert.deepEqual(await res.json(), { stores: 1, marked: 1, refunded: 0 })
  assert.ok(db.rpcCalls.some((c) => c.fn === 'record_payment_matches'))
  assert.ok(!db.rpcCalls.some((c) => c.fn === 'record_payment_refunds'))
})

Deno.test('refundsByOrder: partial refunds, refunds listed without a total, voids and junk', () => {
  assert.deepEqual(refundsByOrder([
    { salesOrderId: 'a', payments: [{ refundedAmount: { value: '5.00' } }] },
    { salesOrderId: 'b', payments: [{ refunds: [{ amount: { value: '3.00' } }, { amount: { value: '2.50' } }] }] },
    { salesOrderId: 'c', payments: [{ refundedAmount: { value: 'oops' } }] },
    { salesOrderId: null, payments: [{ refundedAmount: { value: '9.00' } }] },
    { salesOrderId: 'a', payments: [{ refundedAmount: { value: '1.00' } }] },
  ]), [{ orderId: 'a', refundedCents: 600 }, { orderId: 'b', refundedCents: 550 }])
})
