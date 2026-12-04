import { supabase } from '../lib/supabase'
import { queryKey, useQuery } from '../lib/query'
import { useSession } from '../contexts/session'
import { STALE } from '../constants'
import type { PaymentStore } from '../types'

/**
 * The host's Squarespace stores (#448), read by Settings → Payments (usePaymentStores) and the
 * host form (DetailsSection). Kept small on purpose: what two lazily loaded screens share goes in
 * the web first load (first-visit budget), so connecting, products and links live in their screens.
 */
export const STORE_FUNCTION = 'squarespace-store'

export const storeKeys = {
  stores: (userId: string) => queryKey('payStores', userId),
  products: (storeId: string) => queryKey('payStores', 'products', storeId),
  unmatched: (userId: string) => queryKey('payStores', 'unmatched', userId),
}

/** The stores the viewer can use (theirs and their clubs'; RLS decides). Never the key. */
export function useStoreList() {
  const { userId } = useSession()
  return useQuery<PaymentStore[]>(
    userId ? storeKeys.stores(userId) : null,
    async () => {
      const { data, error } = await supabase.from('payment_stores').select('id, owner_id, club_id, name, domain, last_synced_at, created_at, can_read_refunds, clubs (name)').is('removed_at', null).order('created_at')
      if (error) throw error
      return (data ?? []) as PaymentStore[]
    },
    { staleMs: STALE.detail },
  )
}
