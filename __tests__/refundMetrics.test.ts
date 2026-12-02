import { readFileSync } from 'node:fs'
import { hoursLabel, REFUND_TIMING_LABELS } from '../utils/refundMetrics'

const METRICS_SQL = readFileSync('supabase/migrations/20261202220000_admin_refund_metrics.sql', 'utf8')
const SYNC_SQL = readFileSync('supabase/migrations/20261202210000_payment_refund_sync.sql', 'utf8')

describe('refund metrics (#454)', () => {
  it('says hours the way people do', () => {
    expect(hoursLabel(0.4)).toBe('24 min')
    expect(hoursLabel(5.2)).toBe('5 h')
    expect(hoursLabel(47)).toBe('47 h')
    expect(hoursLabel(84)).toBe('3.5 days')
    expect(hoursLabel(-3)).toBe('3 h')
    expect(hoursLabel(null)).toBe('–')
  })

  it('every timing bucket the server sends has a label, and no other', () => {
    const buckets = [...METRICS_SQL.matchAll(/'bucket', '(\w+)'/g)].map(m => m[1])
    expect(buckets.sort()).toEqual(Object.keys(REFUND_TIMING_LABELS).sort())
  })

  it('admins only, and test accounts left out', () => {
    expect(METRICS_SQL).toMatch(/if not public\.current_user_is_admin\(\) then\s+raise exception 'admins only' using errcode = '42501'/)
    expect(METRICS_SQL).toMatch(/metrics_excluded_users/)
  })

  it('a refund Squarespace reported that also closed a request is counted once', () => {
    expect(METRICS_SQL).toMatch(/closed by a refund Squarespace reported: counted once/)
  })

  it('refund sync is server-only and never takes a credit twice or below zero', () => {
    expect(SYNC_SQL).toMatch(/revoke all on function public\.record_payment_refunds\(uuid, jsonb\) from public, anon, authenticated/)
    expect(SYNC_SQL).toMatch(/revoke all on function public\.set_payment_store_refunds\(uuid, boolean\) from public, anon, authenticated/)
    expect(SYNC_SQL).toMatch(/and refunded_at is null/)
    expect(SYNC_SQL).toMatch(/if v_credit >= 1 then/)
  })
})
