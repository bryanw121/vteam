import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants/cache'
import { fetchMajorCities } from './cities/api'

/** The curated metro list (club metro, home city). Reference data: cached for an hour, shared by every picker. */
export function useMajorCities() {
  return useQuery(queryKey('major_cities'), fetchMajorCities, { staleMs: STALE.reference })
}
