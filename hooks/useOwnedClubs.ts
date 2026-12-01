import { supabase } from '../lib/supabase'
import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants'
import type { OwnedClubOption } from '../types'

/** Clubs the viewer owns (host form's club, a club's Squarespace store). */
export function useOwnedClubs(userId: string | null) {
  return useQuery<OwnedClubOption[]>(
    userId ? queryKey('clubs', 'owned', userId) : null,
    async () => {
      const { data, error } = await supabase
        .from('club_members')
        .select('club_id, clubs (id, name)')
        .eq('user_id', userId as string)
        .eq('role', 'owner')
      if (error) throw error
      return ((data ?? []) as { clubs: OwnedClubOption | null }[])
        .map(m => m.clubs)
        .filter((c): c is OwnedClubOption => !!c)
    },
    { staleMs: STALE.feed, enabled: !!userId },
  )
}
