import { supabase } from '../lib/supabase'
import { queryKey, useQuery } from '../lib/query'
import { useSession } from '../contexts/session'
import { STALE } from '../constants'
import type { PaymentCredit } from '../types'

// Its own module (#454): the Profile tab is in every first visit's scripts, so it imports only
// this read; asking for and answering refunds (hooks/useRefunds) stays in Settings → Payments.

export const refundKeys = {
  credits: (userId: string) => queryKey('payCredits', userId),
  requests: (userId: string) => queryKey('payRefunds', userId),
}

/**
 * The viewer's credit left at each store (#454), for Settings → Payments and the Profile tab.
 * `enabled`: the Profile tab passes false while another tab shows (tabs stay mounted; the
 * startup budget counts every read a first screen sends).
 */
export function useMyCredits(opts?: { enabled?: boolean }) {
  const { userId } = useSession()
  const q = useQuery<PaymentCredit[]>(
    userId ? refundKeys.credits(userId) : null,
    async () => {
      const { data, error } = await supabase.rpc('my_payment_credits' as never)
      if (error) throw error
      return ((data as unknown as PaymentCredit[] | null) ?? [])
    },
    { staleMs: STALE.detail, enabled: opts?.enabled ?? true },
  )
  return q.data ?? []
}
