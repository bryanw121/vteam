import { supabase } from '../../lib/supabase'
import { useQuery } from '../../lib/query'
import { STALE } from '../../constants'
import { STORE_FUNCTION, storeKeys } from '../paymentStoreList'
import type { StoreProduct } from '../../types'
import type { Database } from '../../types/database'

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
  } as Database['public']['Functions']['set_event_payment_link']['Args'])
  if (error) throw error
}

/** Link (or, with null, unlink) a game's Team pass (Dec 5 2026). Set after the game's own product. */
export async function setEventTeamPass(eventId: string, team: { storeId: string; productId: string; variantId: string | null; productUrl: string; productTitle: string; priceCents: number; spots: number } | null): Promise<void> {
  const { error } = await supabase.rpc('set_event_team_pass' as never, {
    p_event_id: eventId,
    p_store_id: team?.storeId ?? null,
    p_product_id: team?.productId ?? null,
    p_variant_id: team?.variantId ?? null,
    p_product_url: team?.productUrl ?? null,
    p_product_title: team?.productTitle ?? null,
    p_price_cents: team?.priceCents ?? null,
    p_spots: team?.spots ?? null,
  } as never)
  if (error) throw error
}
