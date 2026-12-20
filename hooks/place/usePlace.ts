import { useMemo } from 'react'
import { SURFACE_LABELS } from '../../constants'
import { STALE } from '../../constants/cache'
import { useFocusRefetch, useQuery } from '../../lib/query'
import { useSession } from '../../contexts/session'
import { useToday } from '../useToday'
import { externalProgramsKey } from '../useExternalPrograms'
import { fetchExternalPrograms } from '../programs/api'
import { normalizeExternalSessions } from '../../utils/feedItems'
import { groupByDay } from '../../utils'
import { isCurrent } from '../../utils/externalPrograms'
import { isPlace } from '../../utils/place'
import { regionTimeZone } from '../../utils/cityTime'
import { placeKey, readPlaceGames } from './useMoreHere'
import { usualWeek } from './rules'
import type { Place, PlaceGames } from '../../types'

/** Everything at one place (#724): its usual week, its games by day, and leagues and tournaments there. */
export function usePlace(region: string, slug: string) {
  const { userId } = useSession()
  const today = useToday()
  const key = slug ? placeKey(region, slug, userId) : null
  const games = useQuery<PlaceGames>(key, () => readPlaceGames(region, slug, userId), { staleMs: STALE.feed })
  useFocusRefetch(key)
  const programs = useQuery(externalProgramsKey, fetchExternalPrograms, { staleMs: STALE.programs })

  const place = useMemo((): Place | null => {
    if (!games.data) return null
    const { sessions, events } = games.data
    const here = (programs.data ?? []).filter(p => p.region === region && isPlace(p.venue, slug) && isCurrent(p, today))
    const items = [...events, ...normalizeExternalSessions(sessions)].sort((a, b) => a.event_date.localeCompare(b.event_date))
    return {
      name: games.data.name ?? here[0]?.venue ?? events[0]?.location ?? null,
      city: games.data.city ?? here.find(p => p.city)?.city ?? null,
      at: games.data.at,
      surfaces: [...new Set([...sessions, ...here].flatMap(x => (x.surface ? [SURFACE_LABELS[x.surface]] : [])))],
      sessions,
      week: usualWeek(sessions, regionTimeZone(region)),
      days: groupByDay(items),
      programs: here,
      count: items.length,
    }
  }, [games.data, programs.data, region, slug, today])

  return { place, isLoading: games.isLoading, error: games.error, refetch: games.refetch }
}
