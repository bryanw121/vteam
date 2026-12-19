import { supabase } from '../../../lib/supabase'
import { PROFILE_BRIEF } from '../../../constants/selects'
import type { PaymentHoldRow, ProfileBrief, RefundChoice, TeamSpot } from '../../../types'
import { teamSpotsFrom } from '../rules'

/**
 * Pay to join (#448), the game page's calls: the viewer's hold, their credits and their team's
 * spots. Each THROWS on a Supabase `{ error }`. Only the game page imports this, so it stays in the
 * page's own chunk (the product and the Team pass are in setup/api.ts, shared with the host form).
 */

export const HOLD_COLUMNS = 'id, event_id, user_id, held_at, expires_at, paid_at, released_at, left_at, alt_email, paid_cents, paid_with, spots'

export async function fetchHold(eventId: string, userId: string): Promise<PaymentHoldRow | null> {
  const { data, error } = await supabase.from('event_payment_holds').select(HOLD_COLUMNS).eq('event_id', eventId).eq('user_id', userId).maybeSingle()
  if (error) throw error
  return (data as PaymentHoldRow | null) ?? null
}

/** The team's spots: VTeam players first (in the order they joined), then names and open spots. */
export async function fetchTeamSpots(holdId: string): Promise<TeamSpot[]> {
  const [names, players] = await Promise.all([
    supabase.from('event_guests').select('id, first_name').eq('pass_hold_id', holdId).order('joined_at').order('id'),
    supabase.from('event_attendees').select(`user_id, joined_at, profiles!event_attendees_user_id_fkey(${PROFILE_BRIEF})`).eq('pass_hold_id', holdId).order('joined_at'),
  ])
  if (names.error) throw names.error
  if (players.error) throw players.error
  return teamSpotsFrom(
    (players.data ?? []) as unknown as { user_id: string; profiles: ProfileBrief | null }[],
    (names.data ?? []) as { id: string; first_name: string }[],
  )
}

/** Open play credits this game takes (its store; none for a tournament, #454). */
export async function fetchCreditForEvent(eventId: string): Promise<number> {
  const { data, error } = await supabase.rpc('my_credit_for_event' as never, { p_event_id: eventId } as never)
  if (error) throw error
  return (data as unknown as number | null) ?? 0
}

/** The credits there that expire first (Dec 5 2026). */
export async function fetchCreditExpiry(eventId: string): Promise<{ expires_at: string; credits: number } | null> {
  const { data, error } = await supabase.rpc('my_credit_expiry_for_event' as never, { p_event_id: eventId } as never)
  if (error) throw error
  const row = ((data as unknown as { expires_at: string; credits: number }[] | null) ?? [])[0]
  return row ?? null
}

/** Asks the store for new orders now. Its `{ error }` is ignored: the server's minute job checks too. */
export async function syncStoreOrders(eventId: string): Promise<void> {
  await supabase.functions.invoke('squarespace-sync', { body: { eventId } })
}

export async function setPaymentEmail(eventId: string, email: string): Promise<void> {
  const { error } = await supabase.rpc('set_payment_alt_email', { p_event_id: eventId, p_email: email.trim() })
  if (error) throw error
}

/** Joins with an open play credit. Resolves to the status the server saved ('attending', …). */
export async function joinGameWithCredit(eventId: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_with_credit' as never, { p_event_id: eventId } as never)
  if (error) throw error
  return data as unknown as string
}

/** Leaves a paid game. Resolves to the credits the player has at that store afterwards. */
export async function leavePaidGame(eventId: string, choice: RefundChoice): Promise<number> {
  const { data, error } = await supabase.rpc('leave_paid_game' as never, { p_event_id: eventId, p_choice: choice } as never)
  if (error) throw error
  return data as unknown as number
}

export async function joinWithTeamPass(eventId: string, names: string[]): Promise<void> {
  const { error } = await supabase.rpc('join_with_team_pass' as never, { p_event_id: eventId, p_names: names } as never)
  if (error) throw error
}

export async function setTeamSpotName(spotId: string, name: string): Promise<void> {
  const { error } = await supabase.rpc('set_team_spot_name' as never, { p_guest_id: spotId, p_name: name } as never)
  if (error) throw error
}

export async function setTeamSpotPlayer(spotId: string, playerId: string): Promise<void> {
  const { error } = await supabase.rpc('set_team_spot_player', { p_guest_id: spotId, p_user_id: playerId })
  if (error) throw error
}

export async function removeAddedPlayer(eventId: string, playerId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_added_player', { p_event_id: eventId, p_user_id: playerId })
  if (error) throw error
}

export async function creditTeamSpot(spotId: string): Promise<void> {
  const { error } = await supabase.rpc('credit_team_spot' as never, { p_guest_id: spotId } as never)
  if (error) throw error
}
