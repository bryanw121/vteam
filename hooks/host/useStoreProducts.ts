import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useQuery } from '../../lib/query'
import { STALE } from '../../constants'
import { STORE_FUNCTION, storeKeys } from '../paymentStoreList'
import { activeStoreId } from '../../utils/payProducts'
import type { HostPayLink, PaymentStore, PayProductPicker, RpcArgs, StoreProduct } from '../../types'

/** A store's products for the host form's picker (read from Squarespace through the function). */
export function useStoreProducts(storeId: string | null) {
  return useQuery<StoreProduct[]>(
    storeId ? storeKeys.products(storeId) : null,
    async () => {
      const { data, error } = await supabase.functions.invoke<{ products: StoreProduct[] }>(STORE_FUNCTION, { body: { action: 'products', storeId } })
      if (error) throw new Error("Couldn't reach Squarespace. Try again.")
      return data?.products ?? []
    },
    { staleMs: STALE.detail },
  )
}

/**
 * What `PayProductSheet` shows (refactor 11/12): the store it reads (the one the host tapped, else
 * the game's, else the first) and that store's products, read only while the sheet is open.
 */
export function usePayProductPicker(visible: boolean, current: HostPayLink | null, stores: PaymentStore[]): PayProductPicker {
  const [picked, setStoreId] = useState<string | null>(null)
  const storeId = activeStoreId(picked, current?.storeId, stores)
  const products = useStoreProducts(visible ? storeId : null)
  return { storeId, setStoreId, products }
}

/** Link a saved game to a product (or unlink it with null). One call per game. */
export async function setEventPaymentLink(eventId: string, link: { storeId: string; productId: string; variantId: string | null; productUrl: string; productTitle: string; priceCents: number } | null): Promise<void> {
  const { error } = await supabase.rpc('set_event_payment_link', {
    p_event_id: eventId,
    p_store_id: link?.storeId ?? null,
    p_product_id: link?.productId ?? null,
    p_variant_id: link?.variantId ?? null,
    p_product_url: link?.productUrl ?? null,
    p_product_title: link?.productTitle ?? null,
    p_price_cents: link?.priceCents ?? null,
    // Generated Args types every p_ as required, but the function takes nulls to unlink.
  } as RpcArgs<'set_event_payment_link'>)
  if (error) throw error
}

/** Link (or, with null, unlink) a game's Team pass (Dec 5 2026). Set after the game's own product. */
export async function setEventTeamPass(eventId: string, team: { storeId: string; productId: string; variantId: string | null; productUrl: string; productTitle: string; priceCents: number; spots: number } | null): Promise<void> {
  const { error } = await supabase.rpc('set_event_team_pass', {
    p_event_id: eventId,
    p_store_id: team?.storeId ?? null,
    p_product_id: team?.productId ?? null,
    p_variant_id: team?.variantId ?? null,
    p_product_url: team?.productUrl ?? null,
    p_product_title: team?.productTitle ?? null,
    p_price_cents: team?.priceCents ?? null,
    p_spots: team?.spots ?? null,
  } as RpcArgs<'set_event_team_pass'>)
  if (error) throw error
}
