import { supabase } from '../lib/supabase'
import { queryKey, useQuery } from '../lib/query'
import type { QueryResult } from '../lib/query'
import { STALE } from '../constants/cache'
import { useSession } from '../contexts/session'
import type { RefundMetrics } from '../types'

// Its own module (#454): hooks/useAdminMetrics loads on every first visit (Profile's admin
// check), and this read is only used by the Refunds tab.

/** Refunds and credits on paid games (#454), for the same range chips as Overview. */
export function useRefundMetrics(range: { from: string; to: string }, opts?: { enabled?: boolean }): QueryResult<RefundMetrics> {
  const { userId } = useSession()
  return useQuery<RefundMetrics>(
    userId ? queryKey('admin', userId, 'refunds', range.from, range.to) : null,
    async () => {
      const { data, error } = await supabase.rpc('admin_refund_metrics', { p_from: range.from, p_to: range.to })
      if (error) throw error
      return data as unknown as RefundMetrics
    },
    { staleMs: STALE.metrics, enabled: opts?.enabled ?? true, keepPreviousData: true },
  )
}

