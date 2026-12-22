import { queryKey, useQuery } from '../../lib/query'
import { STALE } from '../../constants'
import { placeToFind, withPlace } from '../../utils/hostForm'
import { fetchPlaceUsedBefore } from './api'
import type { CreateEventForm, PlaceCoordinates } from '../../types'

/**
 * The new game's form with its place on the map. A template and Book a court give only the place's
 * name, and a game without coordinates shows in every city: use the listed venue's, or the ones from
 * the host's last game there. Neither: the form asks for the place again (`hostFormProblems`).
 */
export function useHostPlace(form: CreateEventForm, userId: string | null, isEdit: boolean): CreateEventForm {
  const name = isEdit ? null : placeToFind(form)
  const found = useQuery<PlaceCoordinates | null>(
    userId && name ? queryKey('host', 'place', userId, name) : null,
    () => fetchPlaceUsedBefore(userId as string, name as string),
    { staleMs: STALE.feed, enabled: !!userId && !!name },
  )
  return isEdit ? form : withPlace(form, name ? found.data ?? null : null)
}
