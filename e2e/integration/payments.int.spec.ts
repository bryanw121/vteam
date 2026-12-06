/**
 * Pay to join with Squarespace (#448) on the server, the way the app calls it. Connecting a store
 * needs a real Squarespace key (the squarespace-store function checks it with Squarespace), so
 * this covers everything around it: what guests and players can read, every refusal, the hold a
 * player gets only on a linked game, and the jobs clients can't run.
 */
import { test, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { RUN, daysFromNow, ok, refused, signIn, sweep, type Me } from './helpers'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../env'

const TITLE = `${RUN} payments Free game`
const NO_STORE = '00000000-0000-4000-8000-00000000dead'

test.describe.configure({ mode: 'serial' })

let me: Me
let eventId = ''
const guest = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } })

test.beforeAll(async () => {
  me = await signIn()
  await sweep(me, 'events', 'title', 'created_by', `${RUN} payments`)
  const ids = await ok('save_event', () => me.db.rpc('save_event', {
    p_edit_id: null,
    p_event: { title: TITLE, description: 'Integration test game.', location: 'Integration Gym', duration_minutes: 120, max_attendees: 12, price: null, requires_approval: false, surface: 'indoor', club_id: null },
    p_dates: [daysFromNow(5)],
    p_tag_ids: [],
  } as never)) as string[]
  eventId = ids[0]
})
test.afterAll(async () => {
  if (me) await sweep(me, 'events', 'title', 'created_by', `${RUN} payments`, false)
  await me?.db.auth.signOut({ scope: 'local' })
})

test('guests see which product a game uses, and nothing about stores, holds or orders', async () => {
  await ok('links are public', () => guest.from('event_payment_links').select('event_id').limit(1))
  for (const table of ['payment_stores', 'event_payment_holds', 'payment_order_items']) {
    const r = await guest.from(table).select('*').limit(1)
    expect(r.error != null || (r.data ?? []).length === 0, `${table} is closed to guests`).toBe(true)
  }
})

test("a player never reads a store's key, and sees only their own stores", async () => {
  await refused('the key column', () => me.db.from('payment_stores').select('key_secret_id').limit(1))
  const mine = await ok('stores', () => me.db.from('payment_stores').select('id, owner_id').limit(50)) as { owner_id: string }[]
  expect(mine.every(s => s.owner_id === me.id)).toBe(true)
})

test('only a store the host can use links a game; a stranger links nothing', async () => {
  const msg = await refused('link to a store that is not mine', () => me.db.rpc('set_event_payment_link', {
    p_event_id: eventId, p_store_id: NO_STORE, p_product_id: 'p1', p_variant_id: null,
    p_product_url: 'https://example.com/shop/p1', p_product_title: 'Drop-in', p_price_cents: 1200,
  } as never))
  expect(msg).toBeTruthy()
  await refused('a guest links nothing', () => guest.rpc('set_event_payment_link', {
    p_event_id: eventId, p_store_id: null, p_product_id: null, p_variant_id: null, p_product_url: null, p_product_title: null, p_price_cents: null,
  } as never))
  // Unlinking a game that was never linked is fine for its host.
  await ok('unlink', () => me.db.rpc('set_event_payment_link', {
    p_event_id: eventId, p_store_id: null, p_product_id: null, p_variant_id: null, p_product_url: null, p_product_title: null, p_price_cents: null,
  } as never))
})

test('joining a game that is not paid on Squarespace starts no hold', async () => {
  // The host is exempt anyway; this checks the trigger leaves unlinked games alone.
  const holds = await ok('holds', () => me.db.from('event_payment_holds').select('id').eq('event_id', eventId))
  expect(holds).toEqual([])
  await refused('another email needs a hold', () => me.db.rpc('set_payment_alt_email', { p_event_id: eventId, p_email: 'jp@example.com' } as never))
  await refused('not an email', () => me.db.rpc('set_payment_alt_email', { p_event_id: eventId, p_email: 'nope' } as never))
})

test('the server jobs are not callable by players', async () => {
  for (const [fn, args] of [
    ['release_expired_payment_holds', {}],
    ['remind_payment_holds', {}],
    ['payment_sync_work', {}],
    ['record_payment_matches', { p_store_id: NO_STORE, p_matched: [], p_unmatched: [] }],
    ['admit_paid_player', { p_event_id: eventId, p_user_id: me.id }],
    ['payment_store_key', { p_store_id: NO_STORE }],
    ['payment_cron_secret', {}],
    ['save_payment_store', { p_owner: me.id, p_club: null, p_name: 'x', p_domain: 'x.com', p_key: 'x' }],
  ] as const) {
    await refused(fn, () => me.db.rpc(fn, args as never))
  }
})

test("a host can't clear or remove another host's store items", async () => {
  await refused('dismiss', () => me.db.rpc('dismiss_payment_item', { p_store_id: NO_STORE, p_order_id: 'o1', p_line_item_id: 'l1' } as never))
  await refused('remove', () => me.db.rpc('remove_payment_store', { p_store_id: NO_STORE } as never))
})

test('refund credit (#454): nothing paid means nothing to leave with, and credit is the player\'s own', async () => {
  // Not paid for (the host is exempt, and the game isn't linked): leaving through the paid path is refused.
  await refused('leave a game you did not pay for', () => me.db.rpc('leave_paid_game', { p_event_id: eventId, p_choice: 'credit' } as never))
  await refused('a made-up choice', () => me.db.rpc('leave_paid_game', { p_event_id: eventId, p_choice: 'cash' } as never))
  await refused('credit on a game not paid on Squarespace', () => me.db.rpc('join_with_credit', { p_event_id: eventId } as never))
  await refused('answer a refund request that is not yours', () => me.db.rpc('resolve_refund_request', { p_id: NO_STORE, p_action: 'refunded' } as never))
  const credits = await ok('my credit', () => me.db.rpc('my_payment_credits' as never)) as { balance_cents: number }[]
  expect(credits.every(c => c.balance_cents > 0)).toBe(true)
  for (const table of ['payment_credits', 'payment_refund_requests']) {
    const r = await guest.from(table).select('*').limit(1)
    expect(r.error != null || (r.data ?? []).length === 0, `${table} is closed to guests`).toBe(true)
  }
  await refused('a guest leaves nothing', () => guest.rpc('leave_paid_game', { p_event_id: eventId, p_choice: 'none' } as never))
})

test('the order check function refuses players without a waiting payment', async () => {
  const res = await me.db.functions.invoke('squarespace-sync', { body: { eventId } })
  // Not deployed on beta (edge functions live only on live): a 404 from the gateway is fine there.
  expect(res.error, 'a player with no hold is turned away').toBeTruthy()
})

test('team passes (Dec 5 2026): public to read, linked only by the host, and only on a game that has one', async () => {
  await ok('team passes are public', () => guest.from('event_team_passes').select('event_id, spots, price_cents').limit(1))
  await refused('a team pass on a store that is not mine', () => me.db.rpc('set_event_team_pass', {
    p_event_id: eventId, p_store_id: NO_STORE, p_product_id: 'team', p_variant_id: null,
    p_product_url: 'https://example.com/shop/team', p_product_title: 'Team Day Pass', p_price_cents: 6600, p_spots: 6,
  } as never))
  await refused('a guest links no team pass', () => guest.rpc('set_event_team_pass', {
    p_event_id: eventId, p_store_id: null, p_product_id: null, p_variant_id: null, p_product_url: null, p_product_title: null, p_price_cents: null, p_spots: null,
  } as never))
  // The host can always unlink, even when there was nothing linked.
  await ok('unlink a team pass', () => me.db.rpc('set_event_team_pass', {
    p_event_id: eventId, p_store_id: null, p_product_id: null, p_variant_id: null, p_product_url: null, p_product_title: null, p_price_cents: null, p_spots: null,
  } as never))
  await refused('no team pass on a game without one', () => me.db.rpc('join_with_team_pass', { p_event_id: eventId, p_names: [] } as never))
  await refused('a guest holds no team', () => guest.rpc('join_with_team_pass', { p_event_id: eventId, p_names: [] } as never))
  await refused('nobody renames a spot that is not theirs', () => me.db.rpc('set_team_spot_name', { p_guest_id: NO_STORE, p_name: 'Sam' } as never))
})

test('plus ones on VTeam (Dec 5 2026): only friends or past teammates, never a stranger or someone else\'s spot', async () => {
  await refused('a stranger as a +1', () => me.db.rpc('add_player_plus_one', { p_event_id: eventId, p_user_id: NO_STORE } as never))
  await refused('a guest adds nobody', () => guest.rpc('add_player_plus_one', { p_event_id: eventId, p_user_id: NO_STORE } as never))
  await refused('a team spot that is not mine', () => me.db.rpc('set_team_spot_player', { p_guest_id: NO_STORE, p_user_id: NO_STORE } as never))
  await refused('taking off a player I did not add', () => me.db.rpc('remove_added_player', { p_event_id: eventId, p_user_id: NO_STORE } as never))
  // Nobody marks themselves as someone's +1 (that's how a team spot skips paying).
  await refused('marking a join as added by someone', () => me.db.from('event_attendees').insert({ event_id: eventId, user_id: me.id, added_by: NO_STORE } as never))
})
