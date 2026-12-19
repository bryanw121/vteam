import { supabase } from '../../../lib/supabase'
import { COHOST_SELECT, EVENT_DETAIL_SELECT, GUEST_SELECT } from '../../../constants'
import type { EventCohostWithProfile, EventGuest, EventWithDetails, OfflineGame } from '../../../types'

/** The game page's reads for several games at once: three requests however many games there are. */
export async function fetchGames(ids: string[]): Promise<OfflineGame[]> {
  const [events, guests, cohosts] = await Promise.all([
    supabase.from('events').select(EVENT_DETAIL_SELECT).in('id', ids),
    supabase.from('event_guests').select(GUEST_SELECT).in('event_id', ids).order('joined_at', { ascending: true }),
    supabase.from('event_cohosts').select(COHOST_SELECT).in('event_id', ids).order('added_at', { ascending: true }),
  ])
  const error = events.error ?? guests.error ?? cohosts.error
  if (error) throw error
  const savedAt = Date.now()
  const guestRows = (guests.data ?? []) as EventGuest[]
  const cohostRows = (cohosts.data ?? []) as EventCohostWithProfile[]
  return ((events.data ?? []) as unknown as EventWithDetails[]).map(event => ({
    savedAt, event,
    guests: guestRows.filter(g => g.event_id === event.id),
    cohosts: cohostRows.filter(c => c.event_id === event.id),
  }))
}
