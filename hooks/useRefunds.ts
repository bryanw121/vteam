import { useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { invalidate, useQuery } from '../lib/query'
import { toast } from '../lib/toast'
import { track } from '../lib/analytics'
import { useSession } from '../contexts/session'
import { ANALYTICS_EVENTS, STALE } from '../constants'
import type { RefundRequest } from '../types'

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
