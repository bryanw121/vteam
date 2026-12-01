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

/** What the connect call answers when it refuses, in words a host can act on. */
export const CONNECT_ERRORS: Record<string, string> = {
  key: "Squarespace didn't accept that key. Copy it again from Settings → Developer API keys.",
  orders: 'That key can\'t read orders. Make a new key with Orders and Products turned on.',
  'club owners only': 'Only a club owner can connect a store for the club.',
  'too many tries': 'Too many tries. Wait a little and try again.',
}

export async function functionError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response })?.context
  try {
    const body = ctx ? await ctx.json() as { error?: string } : null
    return (body?.error && CONNECT_ERRORS[body.error]) || "Couldn't reach Squarespace. Try again."
  } catch {
    return "Couldn't reach Squarespace. Try again."
  }
}


/** The stores the viewer can use (theirs and their clubs'; RLS decides). Never the key. */
export function useStoreList() {
  const { userId } = useSession()
  return useQuery<PaymentStore[]>(
    userId ? storeKeys.stores(userId) : null,
    async () => {
      const { data, error } = await supabase.from('payment_stores').select('id, owner_id, club_id, name, domain, last_synced_at, created_at').order('created_at')
      if (error) throw error
      return (data ?? []) as PaymentStore[]
    },
    { staleMs: STALE.detail },
  )
}
