import { supabase } from '../../lib/supabase'
import type { PaymentLinkRow, TeamPassRow } from '../../types'

/**
 * A game's Squarespace product (#448), read by the event screen (usePayToJoin) and the host form
 * (useHostPayLink). Its own small module: what two lazily loaded screens share goes in the web
 * first load, so the hooks around it stay in their own screens.
 */
export const LINK_COLUMNS = 'event_id, store_id, product_id, variant_id, product_url, product_title, price_cents'

export async function fetchPaymentLink(eventId: string): Promise<PaymentLinkRow | null> {
  const { data, error } = await supabase.from('event_payment_links').select(LINK_COLUMNS).eq('event_id', eventId).maybeSingle()
  if (error) throw error
  return (data as PaymentLinkRow | null) ?? null
}


/** A game's Team pass (Dec 5 2026), read beside its product by the same two screens. */
export const TEAM_PASS_COLUMNS = 'event_id, store_id, product_id, variant_id, product_url, product_title, price_cents, spots'

export async function fetchTeamPass(eventId: string): Promise<TeamPassRow | null> {
  const { data, error } = await supabase.from('event_team_passes').select(TEAM_PASS_COLUMNS).eq('event_id', eventId).maybeSingle()
  if (error) throw error
  return (data as TeamPassRow | null) ?? null
}
