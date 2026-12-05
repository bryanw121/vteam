import { cents, matchOrders, normalizeEmail, type PaymentHold, type PaymentLink, type SqsOrder } from '../supabase/functions/_shared/squarespaceMatch'

const T = (min: number) => new Date(Date.UTC(2026, 11, 10, 1, 0) + min * 60_000).toISOString()
const link = (eventId: string, productId = 'drop-in', priceCents = 1000, variantId: string | null = null): PaymentLink => ({ eventId, productId, variantId, priceCents })
const hold = (id: string, eventId: string, email: string, at = 0, extra: string[] = []): PaymentHold => ({ id, eventId, emails: [email, ...extra], heldAt: T(at), expiresAt: T(at + 10) })
const order = (id: string, email: string | null, at: number, items: Partial<SqsOrder['lineItems'][number]>[]): SqsOrder => ({
  id, createdOn: T(at), customerEmail: email,
  lineItems: items.map((it, i) => ({ id: `${id}-${i}`, productId: 'drop-in', variantId: null, quantity: 1, unitPricePaid: { value: '10.00', currency: 'USD' }, ...it })),
})

describe('Squarespace order matching (#448)', () => {
  it('reads money and emails the way players type them', () => {
    expect(cents('12.00')).toBe(1200)
    expect(cents('9.99')).toBe(999)
    expect(normalizeEmail('  J.Park@Gmail.com ')).toBe('jpark@gmail.com')
    expect(normalizeEmail('j.park@googlemail.com')).toBe('jpark@gmail.com')
    expect(normalizeEmail('j.park@utexas.edu')).toBe('j.park@utexas.edu')
  })

  it('marks the held player paid when email, product, price and time line up', () => {
    const r = matchOrders([order('o1', 'Bryan@example.com', 3, [{}])], [link('e1')], [hold('h1', 'e1', 'bryan@example.com')])
    expect(r.matched).toEqual([{ holdId: 'h1', orderId: 'o1', lineItemId: 'o1-0', amountCents: 1000 }])
    expect(r.unmatched).toEqual([])
  })

  it('matches an alternate email the player entered, and Gmail dots', () => {
    const r = matchOrders(
      [order('o1', 'jp.volley@example.com', 2, [{}]), order('o2', 'a.b@gmail.com', 2, [{}])],
      [link('e1'), link('e2')],
      [hold('h1', 'e1', 'jordan@example.com', 0, ['jp.volley@example.com']), hold('h2', 'e2', 'ab@gmail.com')],
    )
    expect(r.matched.map(m => m.holdId).sort()).toEqual(['h1', 'h2'])
  })

  it('a player who pays gets in: a different amount or paying after the timer still counts', () => {
    const discounted = matchOrders([order('o2', 'bryan@example.com', 2, [{ unitPricePaid: { value: '8.00', currency: 'USD' } }])], [link('e1')], [hold('h1', 'e1', 'bryan@example.com')])
    expect(discounted.matched.map(m => m.holdId)).toEqual(['h1'])
    // What they actually paid is kept: leaving early gives that back as credit, not the list price (#454).
    expect(discounted.matched[0].amountCents).toBe(800)
    const late = matchOrders([order('o3', 'bryan@example.com', 15, [{}])], [link('e1')], [hold('h1', 'e1', 'bryan@example.com')])
    expect(late.matched.map(m => m.holdId)).toEqual(['h1'])
  })

  it('never guesses a stranger: a different email, or an order from before they joined, is unmatched', () => {
    const r = matchOrders(
      [order('o1', 'someone@else.com', 1, [{}]), order('o0', 'bryan@example.com', -30, [{}])],
      [link('e1')],
      [hold('h1', 'e1', 'bryan@example.com')],
    )
    expect(r.matched).toEqual([])
    expect(r.unmatched.map(u => [u.orderId, u.reason])).toEqual([['o0', 'no-hold'], ['o1', 'no-hold']])
  })

  it('ignores products no game uses', () => {
    const r = matchOrders([order('o1', 'bryan@example.com', 1, [{ productId: 'tshirt' }])], [link('e1')], [hold('h1', 'e1', 'bryan@example.com')])
    expect(r).toEqual({ matched: [], unmatched: [] })
  })

  it('pays only the game the product is linked to (wrong event)', () => {
    const r = matchOrders(
      [order('o1', 'bryan@example.com', 1, [{ productId: 'thu' }])],
      [link('tue', 'tue'), link('thu', 'thu')],
      [hold('h1', 'tue', 'bryan@example.com')],
    )
    expect(r.matched).toEqual([])
    expect(r.unmatched[0].reason).toBe('no-hold')
  })

  it('one product for many games: oldest hold first, one game per unit', () => {
    const r = matchOrders(
      [order('o1', 'bryan@example.com', 4, [{ quantity: 1 }])],
      [link('e1'), link('e2')],
      [hold('h2', 'e2', 'bryan@example.com', 2), hold('h1', 'e1', 'bryan@example.com', 1)],
    )
    expect(r.matched).toEqual([{ holdId: 'h1', orderId: 'o1', lineItemId: 'o1-0', amountCents: 1000 }])
  })

  it('a cart with two games pays both; paying for two spots leaves the extra for the host', () => {
    const both = matchOrders(
      [order('o1', 'bryan@example.com', 3, [{ productId: 'tue' }, { productId: 'thu' }])],
      [link('tue', 'tue'), link('thu', 'thu')],
      [hold('h1', 'tue', 'bryan@example.com'), hold('h2', 'thu', 'bryan@example.com')],
    )
    expect(both.matched.map(m => m.holdId).sort()).toEqual(['h1', 'h2'])
    const extra = matchOrders([order('o1', 'bryan@example.com', 3, [{ quantity: 2 }])], [link('e1')], [hold('h1', 'e1', 'bryan@example.com')])
    expect(extra.matched).toHaveLength(1)
    expect(extra.unmatched.map(u => u.reason)).toEqual(['extra'])
  })

  it('a game linked to one date option only takes that option', () => {
    const r = matchOrders(
      [order('o1', 'bryan@example.com', 1, [{ productId: 'league', variantId: 'dec-15' }])],
      [link('dec8', 'league', 1000, 'dec-8')],
      [hold('h1', 'dec8', 'bryan@example.com')],
    )
    expect(r.matched).toEqual([])
  })

  it('an order item is used once, even across runs', () => {
    const o = order('o1', 'bryan@example.com', 1, [{}])
    const first = matchOrders([o], [link('e1')], [hold('h1', 'e1', 'bryan@example.com')])
    expect(first.matched).toHaveLength(1)
    const again = matchOrders([o], [link('e1')], [hold('h9', 'e1', 'bryan@example.com')], new Set(['o1:o1-0']))
    expect(again).toEqual({ matched: [], unmatched: [] })
  })

  // Team passes (Dec 5 2026): a game's Team pass pays a team hold, its Individual pass a one-spot hold.
  describe('team passes', () => {
    const team = (eventId: string): PaymentLink => ({ ...link(eventId, 'team-pass', 6600), spots: 6 })
    const teamHold = (id: string, eventId: string, email: string): PaymentHold => ({ ...hold(id, eventId, email), spots: 6 })

    it('the Team pass product pays the team hold, once, for every spot', () => {
      const r = matchOrders([order('o1', 'bryan@example.com', 2, [{ productId: 'team-pass', unitPricePaid: { value: '66.00', currency: 'USD' } }])],
        [link('e1'), team('e1')], [teamHold('h1', 'e1', 'bryan@example.com')])
      expect(r.matched).toEqual([{ holdId: 'h1', orderId: 'o1', lineItemId: 'o1-0', amountCents: 6600 }])
    })

    it('an Individual pass never pays a team hold, and a Team pass never pays a one-spot hold', () => {
      const single = matchOrders([order('o1', 'bryan@example.com', 2, [{}])], [link('e1'), team('e1')], [teamHold('h1', 'e1', 'bryan@example.com')])
      expect(single.matched).toEqual([])
      expect(single.unmatched.map(u => u.reason)).toEqual(['no-hold'])
      const teamForOne = matchOrders([order('o2', 'bryan@example.com', 2, [{ productId: 'team-pass' }])], [link('e1'), team('e1')], [hold('h2', 'e1', 'bryan@example.com')])
      expect(teamForOne.matched).toEqual([])
    })

    it('holds without a spot count are one-spot holds, as before', () => {
      const r = matchOrders([order('o1', 'bryan@example.com', 2, [{}])], [{ ...link('e1'), spots: 1 }], [hold('h1', 'e1', 'bryan@example.com')])
      expect(r.matched).toHaveLength(1)
    })
  })
})
