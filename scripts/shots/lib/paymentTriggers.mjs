/**
 * The server's pay-to-join triggers, for the shots mock (#669). Without them the mock joined a
 * Squarespace game straight in (a roster row, no hold), so every browser check saw a flow players
 * never get. Mirrors, in supabase/migrations:
 *   - start_payment_hold (trg_event_attendees_payment_hold): a player who goes in ('attending') on
 *     a game with a payment link, and isn't its host or a co-host, gets an unpaid hold of
 *     payment_hold_minutes() (10); a rejoin restarts an unpaid hold.
 *   - mark_payment_hold_left (trg_event_attendees_payment_left): leaving the roster marks an
 *     unpaid, unreleased hold left_at.
 * `paymentTriggers.test.mjs` reads the minutes from the migrations, so the two can't drift.
 */

/** payment_hold_minutes() on the server. */
export const PAYMENT_HOLD_MINUTES = 10

const key = r => `${r.event_id}|${r.user_id}`

/** The roster's attending set before a write, to compare with after it. */
export function attendingKeys(db) {
  return new Map(db.rowsOf('event_attendees').map(r => [key(r), r.status]))
}

let seq = 0
function holdId() {
  seq += 1
  return `e7190000-0000-4000-8000-${String(seq).padStart(12, '0')}`
}

/**
 * Runs the triggers for one write to event_attendees: `before` is attendingKeys() taken before it,
 * `nowMs` the page's clock. Returns what it did (for tests and logs).
 */
export function afterAttendeesWrite(db, before, nowMs) {
  const done = []
  const rows = db.rowsOf('event_attendees')
  const after = new Map(rows.map(r => [key(r), r]))
  const holds = db.tableRows('event_payment_holds')
  const iso = ms => new Date(ms).toISOString()

  for (const [k, r] of after) {
    if (r.status !== 'attending' || before.get(k) === 'attending') continue
    if (!db.rowsOf('event_payment_links').some(l => l.event_id === r.event_id)) continue
    const event = db.rowsOf('events').find(e => e.id === r.event_id)
    if (event?.created_by === r.user_id) continue
    if (db.rowsOf('event_cohosts').some(c => c.event_id === r.event_id && c.user_id === r.user_id)) continue
    const held = { held_at: iso(nowMs), expires_at: iso(nowMs + PAYMENT_HOLD_MINUTES * 60_000), released_at: null }
    const existing = holds.find(h => key(h) === k)
    if (existing) {
      if (existing.paid_at) continue
      Object.assign(existing, held, { left_at: null })
    } else {
      holds.push({ id: holdId(), event_id: r.event_id, user_id: r.user_id, ...held, paid_at: null, order_id: null, line_item_id: null, alt_email: null, reminded_at: null, left_at: null, paid_cents: null, paid_with: null, spots: 1 })
    }
    done.push(`hold ${k}`)
  }

  for (const k of before.keys()) {
    if (after.has(k)) continue
    const h = holds.find(x => key(x) === k && !x.paid_at && !x.released_at && !x.left_at)
    if (h) { h.left_at = iso(nowMs); done.push(`left ${k}`) }
  }
  return done
}
