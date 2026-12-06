/**
 * A paid Team pass end to end on beta (Dec 5 2026): the e2e account ("Amy") buys a 4-spot team
 * pass, the order comes through, she puts e2efriend ("Bo") on a spot, Bo leaves, and Amy turns the
 * spot he gave back into an open play credit.
 *
 * Paying is the server's job (squarespace-sync calls record_payment_matches with the service
 * role), so this file uses beta's service key, BETA_SERVICE_KEY, to stand in for Squarespace and
 * for e2ebuddy, the game's host. It never runs against anything but beta, and skips without the
 * key or e2efriend.
 */
import { test, expect } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '../env'
import { BUDDY_ID, RUN, daysFromNow, ok, refused, signIn, type Me } from './helpers'
import { signInFriend } from './friend'

const BETA_REF = 'uifolvbwtrbcmfrvelnl'
const SERVICE_KEY = process.env.BETA_SERVICE_KEY ?? ''
const TITLE = `${RUN} team pass`

test.describe.configure({ mode: 'serial' })

let amy: Me
let bo: Me | null = null
let server: SupabaseClient | null = null
let storeId = ''
let eventId = ''
let holdId = ''

/** Beta only: the service key must never reach another project. */
function serviceClient(): SupabaseClient | null {
  if (!SERVICE_KEY) return null
  if (!SUPABASE_URL.includes(BETA_REF)) throw new Error('BETA_SERVICE_KEY is only for the vteam beta project')
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
}

const openSpots = async () => {
  const rows = await ok('team spots', () => amy.db.from('event_guests').select('id, first_name').eq('pass_hold_id', holdId))
  return (rows as { id: string; first_name: string }[]).filter(r => r.first_name === 'Open spot')
}

test.beforeAll(async () => {
  amy = await signIn()
  bo = await signInFriend()
  server = serviceClient()
  if (!server || !bo) return
  // Earlier runs' games go first (the game cascades to its holds, spots and team pass).
  await server.from('events').delete().like('title', '[int %] team pass').eq('created_by', BUDDY_ID)
  // Amy may put Bo on her team: they're friends.
  await ok('friendship', () => server!.from('friendships').upsert(
    [{ user_id: amy.id, friend_id: bo!.id }, { user_id: bo!.id, friend_id: amy.id }], { onConflict: 'user_id,friend_id', ignoreDuplicates: true }))
  storeId = await ok('store', () => server!.rpc('save_payment_store', {
    p_owner: BUDDY_ID, p_club: null, p_name: `${RUN} store`, p_domain: 'int-team-pass.example.com', p_key: 'int-team-pass-key-0000000000000',
  }))
  const ev = await ok('game', () => server!.from('events').insert({
    created_by: BUDDY_ID, title: TITLE, event_date: daysFromNow(3), duration_minutes: 120, max_attendees: 12, location: 'Int Court',
  }).select('id').single())
  eventId = ev.id
  await ok('individual pass', () => server!.from('event_payment_links').insert({
    event_id: eventId, store_id: storeId, product_id: 'int-single', product_url: 'https://example.com/single', product_title: 'Drop-in', price_cents: 1200,
  }))
  await ok('team pass', () => server!.from('event_team_passes').insert({
    event_id: eventId, store_id: storeId, product_id: 'int-team', product_url: 'https://example.com/team', product_title: 'Team Day Pass', price_cents: 4400, spots: 4,
  }))
})

test.afterAll(async () => {
  if (server && eventId) {
    await server.from('payment_credits').delete().eq('event_id', eventId)
    await server.from('events').delete().eq('id', eventId)
  }
  if (server && storeId) await server.from('payment_stores').update({ removed_at: new Date().toISOString() }).eq('id', storeId)
  await amy?.db.auth.signOut({ scope: 'local' })
  await bo?.db.auth.signOut({ scope: 'local' })
})

test('Amy holds a 4-spot team pass and pays for it', async () => {
  test.skip(!server || !bo, 'needs BETA_SERVICE_KEY and e2efriend on beta')
  expect(await ok('join with team pass', () => amy.db.rpc('join_with_team_pass', { p_event_id: eventId, p_names: ['Sam'] }))).toBe(4)
  const hold = await ok('hold', () => amy.db.from('event_payment_holds').select('id, spots').eq('event_id', eventId).eq('user_id', amy.id).single())
  holdId = hold.id
  expect(hold.spots).toBe(4)
  // Squarespace's order comes through.
  await ok('order matched', () => server!.rpc('record_payment_matches', {
    p_store_id: storeId, p_unmatched: [],
    p_matched: [{ holdId, orderId: `${RUN}-order`, lineItemId: `${RUN}-line`, amountCents: 4400 }],
  }))
  const paid = await ok('paid hold', () => amy.db.from('event_payment_holds').select('paid_at').eq('id', holdId).single())
  expect(paid.paid_at).not.toBeNull()
  expect(await openSpots()).toHaveLength(2)
})

test('Amy puts Bo on a spot; he is in without paying', async () => {
  test.skip(!server || !bo, 'needs BETA_SERVICE_KEY and e2efriend on beta')
  const [spot] = await openSpots()
  await ok('team spot player', () => amy.db.rpc('set_team_spot_player', { p_guest_id: spot.id, p_user_id: bo!.id }))
  const row = await ok('Bo on the roster', () => bo!.db.from('event_attendees').select('status, pass_hold_id').eq('event_id', eventId).eq('user_id', bo!.id).single())
  expect(row).toMatchObject({ status: 'attending', pass_hold_id: holdId })
  const bosHold = await ok("Bo's hold", () => bo!.db.from('event_payment_holds').select('id').eq('event_id', eventId).eq('user_id', bo!.id))
  expect(bosHold).toHaveLength(0)
})

test('Bo leaves: the spot comes back to Amy, who is offered a credit', async () => {
  test.skip(!server || !bo, 'needs BETA_SERVICE_KEY and e2efriend on beta')
  await ok('Bo leaves', () => bo!.db.from('event_attendees').delete().eq('event_id', eventId).eq('user_id', bo!.id))
  expect(await openSpots()).toHaveLength(2)
  const told = await ok('notification', () => amy.db.from('notifications').select('body')
    .eq('notification_type', 'teammate_left').contains('data', { event_id: eventId }))
  expect((told as { body: string }[]).some(n => n.body.includes('credit'))).toBe(true)
  const credits = await ok('no credit yet', () => amy.db.from('payment_credits').select('spots').eq('event_id', eventId))
  expect(credits).toHaveLength(0)
})

test("only Amy turns an empty spot into credit, and never a named one", async () => {
  test.skip(!server || !bo, 'needs BETA_SERVICE_KEY and e2efriend on beta')
  const [spot] = await openSpots()
  expect(await refused('Bo credits Amy\'s spot', () => bo!.db.rpc('credit_team_spot', { p_guest_id: spot.id }))).toBe('42501')
  const sam = await ok('Sam', () => amy.db.from('event_guests').select('id').eq('pass_hold_id', holdId).eq('first_name', 'Sam').single())
  expect(await refused('credit a named spot', () => amy.db.rpc('credit_team_spot', { p_guest_id: sam.id }))).toBe('22023')
})

test('Amy takes a credit for the spot: her team covers 3, and she can use it', async () => {
  test.skip(!server || !bo, 'needs BETA_SERVICE_KEY and e2efriend on beta')
  const [spot] = await openSpots()
  expect(await ok('credit spot', () => amy.db.rpc('credit_team_spot', { p_guest_id: spot.id }))).toBe(1)
  expect(await openSpots()).toHaveLength(1)
  const hold = await ok('hold', () => amy.db.from('event_payment_holds').select('spots').eq('id', holdId).single())
  expect(hold.spots).toBe(3)
  const credits = await ok('credit', () => amy.db.from('payment_credits').select('spots').eq('event_id', eventId))
  expect(credits).toEqual([{ spots: 1 }])
  // The credit counts toward another open play game on the same store.
  expect(await ok('credit for this game', () => amy.db.rpc('my_credit_for_event', { p_event_id: eventId }))).toBeGreaterThanOrEqual(1)
})

test('the credit expires in a year; Amy sees it, and only the host sees the store\'s list (Dec 5 2026)', async () => {
  test.skip(!server || !bo, 'needs BETA_SERVICE_KEY and e2efriend on beta')
  const mine = await ok('my credits', () => amy.db.rpc('my_payment_credits'))
  const here = (mine as { store_id: string; spots: number; expiries: { expires_at: string; credits: number }[] }[]).find(c => c.store_id === storeId)
  expect(here?.spots).toBe(1)
  const days = (Date.parse(here!.expiries[0].expires_at) - Date.now()) / 86_400_000
  expect(days).toBeGreaterThan(360)
  expect(await refused("Amy reads the store's credits", () => amy.db.rpc('store_open_credits', { p_store_id: storeId }))).toBe('42501')
})
