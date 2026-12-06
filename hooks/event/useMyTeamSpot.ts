import { supabase } from '../../lib/supabase'
import { queryKey, useQuery } from '../../lib/query'
import { STALE } from '../../constants'

/**
 * Whether the viewer is on someone's Team pass in this game (Dec 5 2026), and whose: read only
 * while they're in, for the leave sheet ("your spot goes back to Bryan's team").
 */
export function useMyTeamSpot(eventId: string, userId: string | null, attending: boolean): string | null {
  const q = useQuery(
    userId && attending ? queryKey('event', eventId, 'myTeamSpot', userId) : null,
    async () => {
      const { data, error } = await supabase
        .from('event_attendees')
        .select('pass_hold_id, added_by')
        .eq('event_id', eventId)
        .eq('user_id', userId as string)
        .maybeSingle()
      if (error) throw error
      const row = data as { pass_hold_id: string | null; added_by: string | null } | null
      return row?.pass_hold_id ? row.added_by : null
    },
    { staleMs: STALE.detail },
  )
  return q.data ?? null
}
