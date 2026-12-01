import { useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { invalidate, useQuery } from '../lib/query'
import { toast } from '../lib/toast'
import { useSession } from '../contexts/session'
import { STALE } from '../constants'
import type { UnmatchedPayment } from '../types'
import { functionError, STORE_FUNCTION, storeKeys, useStoreList } from './paymentStoreList'

const db = supabase

/**
 * The host's Squarespace stores (#448): theirs and their clubs' (RLS decides), connect one with a
 * key (the key goes to the `squarespace-store` function and into Vault, never back), remove one,
 * and the payments nobody matched.
 */
export function usePaymentStores() {
  const { userId } = useSession()

  const stores = useStoreList()

  const connect = useCallback(async (key: string, clubId: string | null): Promise<string | null> => {
    const { data, error } = await supabase.functions.invoke<{ storeId: string; name: string }>(STORE_FUNCTION, { body: { action: 'connect', key: key.trim(), clubId } })
    if (error || !data) return functionError(error)
    if (userId) invalidate(storeKeys.stores(userId))
    toast.show({ variant: 'success', message: `Connected ${data.name}` })
    return null
  }, [userId])

  const remove = useCallback(async (storeId: string) => {
    const { error } = await supabase.rpc('remove_payment_store', { p_store_id: storeId })
    if (error) { toast.error("Couldn't remove the store", error); return }
    if (userId) invalidate(storeKeys.stores(userId))
  }, [userId])

  return { stores: stores.data ?? [], isLoading: stores.isLoading, error: stores.error, connect, remove, refetch: stores.refetch }
}

/** Payments to the host's stores that vteam couldn't place, newest first. */
export function useUnmatchedPayments() {
  const { userId } = useSession()
  const q = useQuery<UnmatchedPayment[]>(
    userId ? storeKeys.unmatched(userId) : null,
    async () => {
      const { data, error } = await db.from('payment_order_items')
        .select('store_id, order_id, line_item_id, order_number, email, amount_cents, product_id, reason, created_at')
        .eq('status', 'unmatched').order('created_at', { ascending: false }).limit(50)
      if (error) throw error
      return (data ?? []) as UnmatchedPayment[]
    },
    { staleMs: STALE.detail },
  )
  const dismiss = useCallback(async (p: UnmatchedPayment) => {
    const { error } = await supabase.rpc('dismiss_payment_item', { p_store_id: p.store_id, p_order_id: p.order_id, p_line_item_id: p.line_item_id })
    if (error) { toast.error("Couldn't clear it", error); return }
    if (userId) invalidate(storeKeys.unmatched(userId))
  }, [userId])
  return { items: q.data ?? [], isLoading: q.isLoading, dismiss }
}

