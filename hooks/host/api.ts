import { supabase } from '../../lib/supabase'
import { recentVenuesFrom } from '../../utils/hostForm'
import type { HostRecent, PlaceCoordinates, TablesInsert, Tag } from '../../types'

/**
 * The host form's Supabase calls (refactor 2/12, ideas/refactor-plan.md), modeled on
 * hooks/tournament/api.ts: explicit columns, typed results, a THROW on a Supabase `{ error }`.
 * The rest of the host hooks' calls move here in a later row.
 */

/** Saves the game just created as one of the host's templates ("Save as template"). */
export async function insertEventTemplate(row: TablesInsert<'user_event_templates'>): Promise<void> {
  const { error } = await supabase.from('user_event_templates').insert(row)
  if (error) throw error
}

const TAG_SELECT = 'id, name, category, display_order'

/** Every tag, in display order. Throws on a Supabase error so `useQuery` keeps the last good list. */
export async function fetchTags(): Promise<Tag[]> {
  const { data, error } = await supabase.from('tags').select(TAG_SELECT).order('display_order', { ascending: true })
  if (error) throw error
  return (data ?? []) as Tag[]
}

/** Where the host's last game at this place was, for a template or Book a court, which carry only its name. */
export async function fetchPlaceUsedBefore(userId: string, location: string): Promise<PlaceCoordinates | null> {
  const { data, error } = await supabase
    .from('events')
    .select('latitude, longitude')
    .eq('created_by', userId)
    .eq('location', location)
    .not('latitude', 'is', null)
    .not('longitude', 'is', null)
    .order('event_date', { ascending: false })
    .limit(1)
  if (error) throw error
  const row = data?.[0]
  return row && row.latitude != null && row.longitude != null ? { latitude: row.latitude, longitude: row.longitude } : null
}

/** The host's latest games: their places (newest first) and the last game that wasn't cancelled. */
export async function fetchHostRecent(userId: string): Promise<HostRecent> {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, location, latitude, longitude, surface, event_date, duration_minutes, max_attendees, venmo_handle, cancelled_at')
    .eq('created_by', userId)
    .order('event_date', { ascending: false })
    .limit(20)
  if (error) throw error
  const rows = data ?? []
  const last = rows.find(r => !r.cancelled_at)
  return {
    venues: recentVenuesFrom(rows),
    last: last ? {
      id: last.id, title: last.title, event_date: last.event_date, duration_minutes: last.duration_minutes,
      max_attendees: last.max_attendees, venmo_handle: last.venmo_handle,
    } : null,
  }
}
