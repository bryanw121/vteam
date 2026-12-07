import { supabase } from '../lib/supabase'
import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants'
import type { ClubBrief } from '../types'

/**
 * The viewer's clubs, name and picture only, for the desktop left rail (Dec 2 2026).
 * One read, wide web only (the rail isn't drawn on phones), under the `clubs` prefix
 * so joining or leaving a club refreshes it.
 */
export function useMyClubsBrief(userId: string | null, enabled: boolean): ClubBrief[] {
  const { data } = useQuery<ClubBrief[]>(
    queryKey('clubs', 'mine-brief', userId),
    async () => {
      const { data, error } = await supabase
        .from('club_members')
        .select('club:clubs(id, name, avatar_url, colors, color_layout)')
        .eq('user_id', userId as string)
        .order('joined_at', { ascending: true })
        .limit(12)
      if (error) throw error
      return ((data ?? []) as unknown as { club: ClubBrief | null }[]).flatMap(r => (r.club ? [r.club] : []))
    },
    { staleMs: STALE.feed, enabled: enabled && !!userId },
  )
  return data ?? []
}
