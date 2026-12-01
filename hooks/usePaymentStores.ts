import { useCallback } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { invalidate, queryKey, useQuery } from '../lib/query'
import { toast } from '../lib/toast'
import { useSession } from '../contexts/session'
import { STALE } from '../constants'
import type { PaymentStore, StoreProduct, UnmatchedPayment } from '../types'

// TEMPORARY: the payment tables aren't in types/database.ts until it is regenerated from live
// after #449 merges; read them through an untyped client with the row types in types/index.ts.
const db = supabase as unknown as SupabaseClient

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

async function functionError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response })?.context
  try {
    const body = ctx ? await ctx.json() as { error?: string } : null
    return (body?.error && CONNECT_ERRORS[body.error]) || "Couldn't reach Squarespace. Try again."
  } catch {
    return "Couldn't reach Squarespace. Try again."
  }
}

/**
 * The host's Squarespace stores (#448): theirs and their clubs' (RLS decides), connect one with a
 * key (the key goes to the `squarespace-store` function and into Vault, never back), remove one,
 * and the payments nobody matched.
 */
export function usePaymentStores() {
  const { userId } = useSession()
  const stores = useQuery<PaymentStore[]>(
    userId ? storeKeys.stores(userId) : null,
    async () => {
      const { data, error } = await db.from('payment_stores').select('id, owner_id, club_id, name, domain, last_synced_at, created_at').order('created_at')
      if (error) throw error
      return (data ?? []) as PaymentStore[]
    },
    { staleMs: STALE.detail },
  )

  const connect = useCallback(async (key: string, clubId: string | null): Promise<string | null> => {
    const { data, error } = await supabase.functions.invoke<{ storeId: string; name: string }>(STORE_FUNCTION, { body: { action: 'connect', key: key.trim(), clubId } })
    if (error || !data) return functionError(error)
    if (userId) invalidate(storeKeys.stores(userId))
    toast.show({ variant: 'success', message: `Connected ${data.name}` })
    return null
  }, [userId])

  const remove = useCallback(async (storeId: string) => {
    const { error } = await supabase.rpc('remove_payment_store' as never, { p_store_id: storeId } as never)
    if (error) { toast.error("Couldn't remove the store", error); return }
    if (userId) invalidate(storeKeys.stores(userId))
  }, [userId])

  return { stores: stores.data ?? [], isLoading: stores.isLoading, error: stores.error, connect, remove, refetch: stores.refetch }
}

/** A store's products for the host form's picker (read from Squarespace through the function). */
export function useStoreProducts(storeId: string | null) {
  return useQuery<StoreProduct[]>(
    storeId ? storeKeys.products(storeId) : null,
    async () => {
      const { data, error } = await supabase.functions.invoke<{ products: StoreProduct[] }>(STORE_FUNCTION, { body: { action: 'products', storeId } })
      if (error) throw new Error(await functionError(error))
      return data?.products ?? []
    },
    { staleMs: STALE.detail },
  )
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
    const { error } = await supabase.rpc('dismiss_payment_item' as never, { p_store_id: p.store_id, p_order_id: p.order_id, p_line_item_id: p.line_item_id } as never)
    if (error) { toast.error("Couldn't clear it", error); return }
    if (userId) invalidate(storeKeys.unmatched(userId))
  }, [userId])
  return { items: q.data ?? [], isLoading: q.isLoading, dismiss }
}

/** Link a saved game to a product (or unlink it with null). One call per game. */
export async function setEventPaymentLink(eventId: string, link: { storeId: string; productId: string; variantId: string | null; productUrl: string; productTitle: string; priceCents: number } | null): Promise<void> {
  const { error } = await supabase.rpc('set_event_payment_link' as never, {
    p_event_id: eventId,
    p_store_id: link?.storeId ?? null,
    p_product_id: link?.productId ?? null,
    p_variant_id: link?.variantId ?? null,
    p_product_url: link?.productUrl ?? null,
    p_product_title: link?.productTitle ?? null,
    p_price_cents: link?.priceCents ?? null,
  } as never)
  if (error) throw error
}
