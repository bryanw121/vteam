import { useQuery } from '../../lib/query'
import { STALE } from '../../constants'
import { fetchMyDenialReason } from './actions/api'
import { eventKeys } from './keys'

/**
 * The host's reason for denying the viewer's join request. Reasons live in
 * `event_attendee_denials`, readable only by that attendee and the event's
 * host and co-hosts (never on the public roster rows). Fetched only once the
 * roster shows the viewer as denied.
 */
export function useMyDenialReason(eventId: string, userId: string | null, isDenied: boolean): string | null {
  const { data } = useQuery(
    userId ? eventKeys.myDenial(eventId, userId) : null,
    () => fetchMyDenialReason(eventId, userId as string),
    { staleMs: STALE.detail, enabled: isDenied && !!userId },
  )
  return data ?? null
}
