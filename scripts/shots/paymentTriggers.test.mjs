// The shots mock's pay-to-join triggers (#669) behave like the server's and can't drift from it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PAYMENT_HOLD_MINUTES, afterAttendeesWrite, attendingKeys } from './lib/paymentTriggers.mjs'

const MIGRATIONS = join(import.meta.dirname, '..', '..', 'supabase', 'migrations')

test('the hold length matches payment_hold_minutes() in the latest migration that sets it', () => {
  const files = readdirSync(MIGRATIONS).filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql')).sort()
  let minutes = null
  for (const f of files) {
    const m = readFileSync(join(MIGRATIONS, f), 'utf8').match(/function public\.payment_hold_minutes\(\)[^$]*\$\$\s*select\s+(\d+)\s*\$\$/i)
    if (m) minutes = Number(m[1])
  }
  assert.equal(minutes, PAYMENT_HOLD_MINUTES)
})

test('every trigger the mock copies still exists on the server', () => {
  const sql = readdirSync(MIGRATIONS).filter(f => !f.endsWith('.down.sql')).map(f => readFileSync(join(MIGRATIONS, f), 'utf8')).join('\n')
  assert.match(sql, /create trigger trg_event_attendees_payment_hold\s+after insert or update of status on public\.event_attendees/)
  assert.match(sql, /create trigger trg_event_attendees_payment_left\s+after delete on public\.event_attendees/)
})

function fakeDb({ attendees = [], links = [], events = [], cohosts = [], holds = [] }) {
  const store = { event_attendees: attendees, event_payment_links: links, events, event_cohosts: cohosts, event_payment_holds: holds }
  return { rowsOf: t => store[t] ?? [], tableRows: t => (store[t] ??= []), store }
}
const NOW = Date.parse('2026-12-11T16:00:00Z')

test('a join on a paid game holds the spot; host, co-host and unpaid games get none', () => {
  const db = fakeDb({ links: [{ event_id: 'g' }], events: [{ id: 'g', created_by: 'host' }, { id: 'free', created_by: 'host' }], cohosts: [{ event_id: 'g', user_id: 'co' }] })
  const before = attendingKeys(db)
  db.store.event_attendees.push(
    { event_id: 'g', user_id: 'me', status: 'attending' },
    { event_id: 'g', user_id: 'host', status: 'attending' },
    { event_id: 'g', user_id: 'co', status: 'attending' },
    { event_id: 'g', user_id: 'wait', status: 'waitlisted' },
    { event_id: 'free', user_id: 'me', status: 'attending' },
  )
  assert.deepEqual(afterAttendeesWrite(db, before, NOW), ['hold g|me'])
  const [h] = db.store.event_payment_holds
  assert.equal(Date.parse(h.expires_at) - Date.parse(h.held_at), PAYMENT_HOLD_MINUTES * 60_000)
  assert.equal(h.paid_at, null)
})

test('leaving marks an unpaid hold left; a rejoin starts it again; a paid hold is never touched', () => {
  const holds = [{ event_id: 'g', user_id: 'me', paid_at: null, released_at: null, left_at: null }, { event_id: 'g', user_id: 'paid', paid_at: 'x', released_at: null, left_at: null }]
  const db = fakeDb({ links: [{ event_id: 'g' }], events: [{ id: 'g', created_by: 'host' }], holds, attendees: [{ event_id: 'g', user_id: 'me', status: 'attending' }, { event_id: 'g', user_id: 'paid', status: 'attending' }] })
  let before = attendingKeys(db)
  db.store.event_attendees = []
  assert.deepEqual(afterAttendeesWrite(db, before, NOW), ['left g|me'])
  assert.ok(holds[0].left_at)
  assert.equal(holds[1].left_at, null)
  before = attendingKeys(db)
  db.store.event_attendees = [{ event_id: 'g', user_id: 'me', status: 'attending' }]
  assert.deepEqual(afterAttendeesWrite(db, before, NOW + 60_000), ['hold g|me'])
  assert.equal(holds[0].left_at, null)
})
