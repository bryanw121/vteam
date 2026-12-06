import { useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { invalidate, useQuery } from '../lib/query'
import { toast } from '../lib/toast'
import { track } from '../lib/analytics'
import { useSession } from '../contexts/session'
import { ANALYTICS_EVENTS, STALE } from '../constants'
import type { RefundRequest, StoreOpenCredits } from '../types'
import { queryKey } from '../lib/query'

const db = supabase

import { refundKeys } from './useMyCredits'

export { refundKeys, useMyCredits } from './useMyCredits'

/**
 * Open refund requests on the stores the host can use (#454), oldest first, and answering one:
 * refunded (they did it in Squarespace), credited (credit at the store instead) or declined.
 */
export function useRefundRequests(storeIds: string[]) {
  const { userId } = useSession()
  const key = userId && storeIds.length ? refundKeys.requests(userId) : null
  const q = useQuery<RefundRequest[]>(
    key,
    async () => {
      const { data, error } = await db.from('payment_refund_requests' as never)
        .select('id, event_id, event_title, user_id, store_id, amount_cents, order_number, late, status, created_at, profiles(first_name, last_name, username)')
        .eq('status', 'open').in('store_id', storeIds).order('created_at').limit(50)
      if (error) throw error
      return ((data as unknown as RefundRequest[] | null) ?? [])
    },
    { staleMs: STALE.detail },
  )
  const resolve = useCallback(async (r: RefundRequest, action: 'refunded' | 'credited' | 'declined') => {
    const { error } = await db.rpc('resolve_refund_request' as never, { p_id: r.id, p_action: action } as never)
    if (error) { toast.error("Couldn't save that", error); return }
    track(ANALYTICS_EVENTS.payRefundResolved, { action })
    if (userId) invalidate(refundKeys.requests(userId))
  }, [userId])
  return { items: q.data ?? [], resolve }
}

/**
 * Every open credit at a store the host can use (Dec 5 2026), per player: the same ledger rows the
 * players' own balances count (`payment_credits_open`), so the two never disagree.
 */
export function useStoreOpenCredits(storeId: string | null) {
  const { userId } = useSession()
  const q = useQuery<StoreOpenCredits>(
    userId && storeId ? queryKey('payOpenCredits', userId, storeId) : null,
    async () => {
      const { data, error } = await db.rpc('store_open_credits' as never, { p_store_id: storeId } as never)
      if (error) throw error
      const v = data as unknown as StoreOpenCredits | null
      return { price_cents: v?.price_cents ?? null, players: Array.isArray(v?.players) ? v.players : [] }
    },
    { staleMs: STALE.detail },
  )
  return q.data ?? null
}
