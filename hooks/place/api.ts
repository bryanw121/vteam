import { supabase } from '../../lib/supabase'
import { EVENT_CARD_LIST_SELECT, EVENT_CARD_MY_ATTENDANCE_SELECT, EXTERNAL_SESSION_MAX_AGE_MS, EXTERNAL_SESSION_SELECT, FEED_WINDOW_DAYS } from '../../constants/events'
import { regionVenues } from '../../constants/feedRegions'
import { attachEventCardPreviews } from '../../utils/eventCardPreviews'
import { sessionConfirmation } from '../../utils/externalFreshness'
import { cityToday, regionTimeZone } from '../../utils/cityTime'
import { gameInFeedRegion } from '../../utils/feedRegion'
import { gameIsHere, isPlace, placePattern, SAME_PLACE_KM } from '../../utils/place'
import type { EventWithDetails, ExternalSession, PlaceGames } from '../../types'

/**
 * A place's Supabase calls (#724), modeled on hooks/tournament/api.ts: explicit columns, typed
 * results, and a THROW on a Supabase `{ error }`. Guests can read both tables.
 */

const DAY = 86_400_000
/** SAME_PLACE_KM in degrees, a little wide (longitude shrinks away from the equator); `gameIsHere` is exact. */
const BOX = (SAME_PLACE_KM / 111) * 2

/** The sessions and vteam games at a place from now through the feed's window, soonest first. */
export async function fetchPlaceGames(region: string, slug: string, userId: string | null, nowMs: number): Promise<PlaceGames> {
  const now = new Date(nowMs).toISOString()
  const end = new Date(nowMs + FEED_WINDOW_DAYS * DAY).toISOString()
  const sessionsRes = await supabase
    .from('external_sessions')
    .select(EXTERNAL_SESSION_SELECT)
    .eq('region', region)
    .ilike('venue', placePattern(slug))
    .eq('canceled', false)
    .gte('updated_at', new Date(nowMs - EXTERNAL_SESSION_MAX_AGE_MS).toISOString())
    .gte('starts_at', now)
    .lt('starts_at', end)
    .order('starts_at', { ascending: true })
  if (sessionsRes.error) throw sessionsRes.error
  const today = cityToday(nowMs, regionTimeZone(region))
  // The feed's own rule: a source not confirmed for a week is left out.
  const sessions = ((sessionsRes.data ?? []) as ExternalSession[]).filter(s => isPlace(s.venue, slug) && sessionConfirmation(s, today).state !== 'hidden')

  const venue = regionVenues(region).find(v => isPlace(v.label, slug)) ?? null
  const placed = sessions.find(s => s.latitude != null && s.longitude != null)
  const at = placed ? { latitude: placed.latitude as number, longitude: placed.longitude as number } : venue ? { latitude: venue.latitude, longitude: venue.longitude } : null

  const named = `location.ilike.${placePattern(slug, '*')}`
  const near = at && `and(latitude.gte.${at.latitude - BOX},latitude.lte.${at.latitude + BOX},longitude.gte.${at.longitude - BOX},longitude.lte.${at.longitude + BOX})`
  let query = supabase
    .from('events')
    .select(userId ? `${EVENT_CARD_LIST_SELECT}, ${EVENT_CARD_MY_ATTENDANCE_SELECT}` : EVENT_CARD_LIST_SELECT)
    .is('cancelled_at', null)
    .gte('event_date', now)
    .lt('event_date', end)
    .or(near ? `${named},${near}` : named)
    .order('event_date', { ascending: true })
  if (userId) query = query.eq('my_attendance.user_id', userId)
  const eventsRes = await query
  if (eventsRes.error) throw eventsRes.error
  // The select is chosen at runtime (with/without my_attendance), so PostgREST inference gives up.
  const events = ((eventsRes.data ?? []) as unknown as EventWithDetails[]).filter(e => gameIsHere(e, slug, at) && gameInFeedRegion(e, region))
  return { name: sessions[0]?.venue ?? venue?.label ?? null, city: sessions.find(s => s.city)?.city ?? null, at, sessions, events: await attachEventCardPreviews(events) }
}
