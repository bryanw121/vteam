import { supabase } from '../../../lib/supabase'
import type { BringItem, PaymentLinkRow, TeamPassRow } from '../../../types'

/**
 * What a host set up on a game, read by the game page and the host form: its Squarespace product
 * (#448), its Team pass (Dec 5 2026) and What to bring (#256). Its own small module: what two lazily
 * loaded screens share goes in the web first load, so the hooks around it stay in their own screens.
 * Each read throws on a Supabase error.
 */
const LINK_COLUMNS = 'event_id, store_id, product_id, variant_id, product_url, product_title, price_cents'

export async function fetchPaymentLink(eventId: string): Promise<PaymentLinkRow | null> {
  const { data, error } = await supabase.from('event_payment_links').select(LINK_COLUMNS).eq('event_id', eventId).maybeSingle()
  if (error) throw error
  return (data as PaymentLinkRow | null) ?? null
}

const TEAM_PASS_COLUMNS = 'event_id, store_id, product_id, variant_id, product_url, product_title, price_cents, spots'

export async function fetchTeamPass(eventId: string): Promise<TeamPassRow | null> {
  const { data, error } = await supabase.from('event_team_passes').select(TEAM_PASS_COLUMNS).eq('event_id', eventId).maybeSingle()
  if (error) throw error
  return (data as TeamPassRow | null) ?? null
}

/** `get_event_bring_list`: the event's items with coverage (names only for signed-in callers). */
export async function fetchBringList(eventId: string): Promise<BringItem[]> {
  // TEMPORARY cast: the bring-list RPCs aren't in types/database.ts until it is regenerated from live after merge (#256).
  const { data, error } = await supabase.rpc('get_event_bring_list' as never, { p_event_id: eventId } as never)
  if (error) throw error
  return ((data ?? []) as unknown as BringItem[]).map(i => ({ ...i, claimers: Array.isArray(i.claimers) ? i.claimers : [] }))
}
