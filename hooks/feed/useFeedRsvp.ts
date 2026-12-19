import { useCallback, useRef, useState } from 'react'
import { EVENT_JUST_FILLED_BODY, EVENT_JUST_FILLED_TITLE } from '../../constants'
import { invalidate } from '../../lib/query'
import { applySelf, selfStatusOf } from '../../lib/attendance'
import { writeSelf } from '../event/api'
import { toast } from '../../lib/toast'
import { eventKeys } from '../event/keys'
import { FEED_PREFIX } from './state'
import type { FeedRsvpResult, FeedRsvpVars } from '../../types'

// RSVP from a feed card.

// The write and the caches it updates are shared with the game page and chat cards (#642).
export { withMyAttendance } from '../../lib/attendance'

async function writeRsvp({ eventId, action, userId }: FeedRsvpVars): Promise<FeedRsvpResult> {
  if (action === 'leave') {
    await writeSelf(eventId, userId, 'leave')
    return { status: null }
  }
  // The database enforces capacity: if the last spot went to someone else first,
  // the insert is saved as 'waitlisted', so read back which status we actually got.
  const status = selfStatusOf(await writeSelf(eventId, userId, 'join')) === 'waitlisted' ? 'waitlisted' : 'attending'
  // Correct the optimistic "Going" before `invalidates` refetches (a write after
  // that would cancel the refetch).
  if (status === 'waitlisted') applySelf(eventId, userId, 'waitlisted')
  return { status }
}

/**
 * Join / leave from a feed card: optimistic `my_attendance` + attending count,
 * rolled back with an alert on error. One write per event at a time (a second
 * tap on the same card is ignored), but different cards can be in flight
 * together. On success the event's detail entry is invalidated so a recently
 * opened event page doesn't show a stale Join button; the feed is invalidated
 * once no card write is pending, so a refetch can't clobber another card's
 * optimistic state.
 */
export function useFeedRsvp() {
  const pendingRef = useRef(new Set<string>())
  const [pendingEventIds, setPendingEventIds] = useState<ReadonlySet<string>>(() => new Set())

  // Retry from the failure toast runs the same RSVP again.
  const rsvpRef = useRef<(vars: FeedRsvpVars) => Promise<void>>(async () => {})
  const rsvp = useCallback(async (vars: FeedRsvpVars) => {
    const { eventId, action, userId } = vars
    if (pendingRef.current.has(eventId)) return
    pendingRef.current.add(eventId)
    setPendingEventIds(new Set(pendingRef.current))

    const rollback = applySelf(eventId, userId, action === 'join' ? 'attending' : null)
    try {
      const result = await writeRsvp(vars)
      invalidate(eventKeys.root(eventId))
      if (action === 'join' && result.status === 'waitlisted') toast.show({ title: EVENT_JUST_FILLED_TITLE, message: EVENT_JUST_FILLED_BODY, variant: 'warning' })
    } catch (e) {
      rollback()
      console.error('[useFeedRsvp]', e instanceof Error ? e.message : (e as { message?: string })?.message ?? e)
      toast.error(action === 'join' ? "Couldn't join" : "Couldn't leave", e, { label: 'Retry', onPress: () => { void rsvpRef.current(vars) } })
    } finally {
      pendingRef.current.delete(eventId)
      setPendingEventIds(new Set(pendingRef.current))
      if (pendingRef.current.size === 0) invalidate(FEED_PREFIX)
    }
  }, [])
  rsvpRef.current = rsvp

  const isPending = useCallback((eventId: string) => pendingEventIds.has(eventId), [pendingEventIds])

  return { rsvp, pendingEventIds, isPending }
}
