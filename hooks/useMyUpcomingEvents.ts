import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchWaitlistRows } from './feed/api'
import { selectMyUpcomingEvents, waitlistPositionsFor } from './feed/rules'
import type { EventWithDetails, MyUpcomingEvent } from '../types'

/**
 * Waitlist positions for the events where the viewer is waitlisted.
 *
 * Position can't come from the feed query: it depends on where the viewer sits
 * among *all* waitlisted rows for that event, and the feed's `my_attendance`
 * embed is scoped to the viewer. Fetching it needs the other rows — but only for
 * the handful of events the viewer is actually waitlisted on, which is almost
 * always zero. No waitlisted events → no query at all.
 */
export function useWaitlistPositions(eventIds: string[], userId: string | null) {
  const [positions, setPositions] = useState<Record<string, number>>({})
  // Join the ids so the effect keys off contents, not array identity — the
  // caller rebuilds this array on every render.
  const key = eventIds.join(',')
  const latestRequest = useRef(0)

  useEffect(() => {
    if (!userId || eventIds.length === 0) {
      setPositions({})
      return
    }
    const requestId = ++latestRequest.current
    void (async () => {
      const rows = await fetchWaitlistRows(eventIds).catch(() => null)
      // A later request already answered — discard this one.
      if (requestId !== latestRequest.current) return
      if (!rows) return
      setPositions(waitlistPositionsFor(rows, userId))
    })()
  }, [key, userId]) // eslint-disable-line react-hooks/exhaustive-deps

  return positions
}

/**
 * The "You're going" rail's data. Derives from events already in memory, then
 * hydrates waitlist positions only when the viewer is actually waitlisted.
 *
 * `nowMs` is a parameter so tests can pin it; callers pass nothing and get a
 * value that advances each minute, which is what drops a finished event off the
 * rail without a refetch.
 */
export function useMyUpcomingEvents(
  events: EventWithDetails[],
  userId: string | null,
  nowMs?: number,
): MyUpcomingEvent[] {
  const [tickNow, setTickNow] = useState(() => Date.now())
  useEffect(() => {
    if (nowMs !== undefined) return
    const t = setInterval(() => setTickNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [nowMs])

  const effectiveNow = nowMs ?? tickNow

  const mine = useMemo(
    () => selectMyUpcomingEvents(events, userId, effectiveNow),
    [events, userId, effectiveNow],
  )

  const waitlistedIds = useMemo(
    () => mine.filter(m => m.status === 'waitlisted').map(m => m.event.id),
    [mine],
  )
  const positions = useWaitlistPositions(waitlistedIds, userId)

  return useMemo(
    () => mine.map(m => (
      m.status === 'waitlisted' && positions[m.event.id] !== undefined
        ? { ...m, waitlistPosition: positions[m.event.id] }
        : m
    )),
    [mine, positions],
  )
}
