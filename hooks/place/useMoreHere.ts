import { STALE } from '../../constants/cache'
import { queryKey, useQuery } from '../../lib/query'
import { useSession } from '../../contexts/session'
import { placeSlug } from '../../utils/placeSlug'
import type { ExternalSession, PlaceGames } from '../../types'

// Its own small module: the session sheet, which uses it, is in every first visit's scripts; the
// place's page and its reads (./api, loaded when asked) are not (#724).

export const placeKey = (region: string, slug: string, userId: string | null) => queryKey('place', region, slug, userId ?? '_')

export const readPlaceGames = (region: string, slug: string, userId: string | null): Promise<PlaceGames> =>
  import('./api').then(m => m.fetchPlaceGames(region, slug, userId, Date.now()))

/** How many other games are at a session's place: the sheet's "N more here". Loads what the page then opens with. */
export function useMoreHere(session: ExternalSession | null): number {
  const { userId } = useSession()
  const slug = session ? placeSlug(session.venue) : ''
  const region = session?.region ?? ''
  const { data } = useQuery<PlaceGames>(slug && region ? placeKey(region, slug, userId) : null, () => readPlaceGames(region, slug, userId), { staleMs: STALE.feed })
  if (!session || !data) return 0
  return data.sessions.filter(s => s.id !== session.id).length + data.events.length
}
