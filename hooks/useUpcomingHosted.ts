import { supabase } from '../lib/supabase'
import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants/cache'
import { EVENT_CARD_LIST_SELECT_MINIMAL } from '../constants'
import { useSession } from '../contexts/session'
import type { EventHistoryKind, EventWithDetails } from '../types'

// Its own file, apart from useEventHistory: Settings → Hosting and → History are separate lazy
// chunks, and a module both import moves into the shared first-load bundle (with the paging code).

export const eventHistoryKey = (kind: EventHistoryKind, userId: string | null) => queryKey('history', kind, userId)

/** The viewer's upcoming hosted events: few by nature, so one read (#185). */
export async function fetchUpcomingHosted(userId: string): Promise<EventWithDetails[]> {
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_CARD_LIST_SELECT_MINIMAL)
    .eq('created_by', userId)
    .gte('event_date', new Date().toISOString())
    .order('event_date', { ascending: true })
  if (error) throw error
  return (data ?? []) as EventWithDetails[]
}

/** Upcoming hosted games (Settings → Hosting). */
export function useUpcomingHosted() {
  const { userId } = useSession()
  return useQuery(eventHistoryKey('hosted-upcoming', userId), () => fetchUpcomingHosted(userId as string), {
    staleMs: STALE.feed,
    enabled: !!userId,
  })
}
