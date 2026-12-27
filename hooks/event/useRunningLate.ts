import { useMutation } from '../../lib/query'
import { toast } from '../../lib/toast'
import { RUNNING_LATE_COPY } from '../../constants/copy'
import { profileDisplayName } from '../../utils'
import { useNow } from '../useNow'
import { setRunningLate } from './actions/api'
import { attendeeRowsWithProfiles, eventDateMs } from './derive'
import { eventKeys, patchQuery } from './keys'
import { canSayLate } from './rules'
import { reportEventError } from './telemetry'
import type { EventAttendeeWithProfile, EventData, EventWithDetails, LateMinutes, RunningLateModel } from '../../types'

/** Put `late` on the viewer's own row in the cached game, and give back what it was. */
function patchMine(id: string, userId: string, late: { late_minutes: number | null; late_at: string | null }) {
  let before: EventAttendeeWithProfile | undefined
  patchQuery<EventWithDetails | null>(eventKeys.root(id), ev => ev ? {
    ...ev,
    event_attendees: attendeeRowsWithProfiles(ev).map(r => {
      if (r.user_id !== userId) return r
      before = r
      return { ...r, ...late }
    }),
  } : ev)
  return before
}

/**
 * The game page's "Running late?" card (#800): for a player who is going (not the host), from 2
 * hours before the start to 30 minutes after it. A tap shows at once (optimistic) and tells the host
 * and co-hosts through `set_running_late`; a refusal puts it back and says why. Null when the card
 * doesn't show. The clock is checked each minute, so the card appears while the page is open.
 */
export function useRunningLate(data: EventData, isAttending: boolean): RunningLateModel | null {
  const { id, userId, event, roster } = data
  const now = useNow(60_000)

  const save = useMutation(
    async (minutes: LateMinutes | null) => {
      await setRunningLate(id, minutes)
      return true
    },
    {
      onMutate: minutes => {
        if (!userId) return undefined
        const before = patchMine(id, userId, { late_minutes: minutes, late_at: minutes === null ? null : new Date().toISOString() })
        return () => {
          if (before) patchMine(id, userId, { late_minutes: before.late_minutes ?? null, late_at: before.late_at ?? null })
        }
      },
      onError: (e, minutes) => {
        reportEventError(id, userId, 'handleRunningLate', e, { minutes })
        toast.error(RUNNING_LATE_COPY.failed, e)
      },
    },
  )

  if (!event || !userId) return null
  const show = canSayLate({
    startMs: eventDateMs(event.event_date),
    cancelled: !!event.cancelled_at,
    isAttending,
    isCreator: event.created_by === userId,
    now,
  })
  if (!show) return null
  const mine = roster.attendingRows.find(r => r.user_id === userId) as { late_minutes?: number | null } | undefined
  const minutes = (mine?.late_minutes ?? null) as LateMinutes | null
  const host = event.profiles ? (event.profiles.first_name || profileDisplayName(event.profiles)) : 'the host'
  return {
    minutes,
    hostName: host,
    saving: save.isPending,
    choose: m => { if (m !== minutes) void save.mutate(m) },
    undo: () => { void save.mutate(null) },
  }
}
