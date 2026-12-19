import { useCallback, useMemo } from 'react'
import { getQueryData, queryKey, setQueryData, useFocusRefetch, useMutation, useQuery } from '../../lib/query'
import { useRealtimeChannel } from '../../lib/realtime'
import { toast } from '../../lib/toast'
import { track } from '../../lib/analytics'
import { STALE } from '../../constants/cache'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { COURT_QUEUE_COPY } from '../../constants/copy'
import { fetchCourtQueue, saveCourtQueue } from './actions/api'
import { courtQueueFromRow, courtQueueRuleName, courtQueueTeams, type CourtQueueRow } from './rules'
import type { CourtQueue, CourtQueueRule, CourtQueueState } from '../../types'

/**
 * An event's court queue for open play (#333): read by anyone who can see the
 * event, kept live by realtime, saved by the host or a co-host through
 * save_court_queue(), which refuses a save that started from an older version
 * (another phone saved first: we show theirs).
 */

export function courtQueueKey(eventId: string): string {
  return queryKey('court-queue', eventId)
}

type SaveVars = { state: CourtQueueState; rule: CourtQueueRule; ended?: boolean; expected: number }

export function useCourtQueue(eventId: string | undefined, opts?: { enabled?: boolean }) {
  const enabled = (opts?.enabled ?? true) && !!eventId
  const key = eventId ? courtQueueKey(eventId) : null
  const { data, isLoading, error, refetch } = useQuery<CourtQueue | null>(
    key,
    () => fetchCourtQueue(eventId as string),
    { staleMs: STALE.courtQueue, enabled },
  )
  useFocusRefetch(key)

  const bindings = useMemo(() => (eventId ? [{
    event: '*' as const,
    table: 'event_court_queues',
    filter: `event_id=eq.${eventId}`,
    handler: (payload: { new?: CourtQueueRow; eventType?: string }) => {
      if (!key) return
      if (payload.eventType === 'DELETE') { setQueryData<CourtQueue | null>(key, null); return }
      const next = courtQueueFromRow(payload.new)
      // Our own save already put this version (or a newer one) in the cache.
      if (next) setQueryData<CourtQueue | null>(key, prev => (prev && prev.version >= next.version ? prev : next))
    },
  }] : []), [eventId, key])
  useRealtimeChannel(eventId ? `court-queue:${eventId}` : null, bindings, { enabled, onReconnect: () => { void refetch({ force: true }) } })

  const save = useMutation<SaveVars, CourtQueue | null>(
    vars => saveCourtQueue(eventId as string, vars),
    {
      onMutate: ({ state, rule, ended, expected }) => {
        if (!key) return undefined
        const before = getQueryData<CourtQueue | null>(key)
        setQueryData<CourtQueue | null>(key, {
          eventId: eventId as string, rule, state, ended: !!ended,
          version: expected + 1, updatedAt: new Date().toISOString(),
        })
        return () => setQueryData<CourtQueue | null>(key, before ?? null)
      },
      onSuccess: (saved) => {
        if (key && saved) setQueryData<CourtQueue | null>(key, saved)
      },
      onError: (e) => {
        const code = (e as { code?: string }).code
        if (code === 'PT409') {
          toast.show({ message: COURT_QUEUE_COPY.conflict, variant: 'info' })
        } else {
          toast.error(COURT_QUEUE_COPY.failed, e)
        }
        void refetch({ force: true })
      },
    },
  )

  const queue = data ?? null
  const apply = useCallback((state: CourtQueueState, rule: CourtQueueRule, extra?: { ended?: boolean; event?: 'start' | 'result' | 'end' }) => {
    // One save at a time (the buttons are disabled while one is out).
    if (save.isPending) return
    const expected = queue?.version ?? 0
    void save.mutate({ state, rule, ended: extra?.ended, expected })
    if (extra?.event === 'start') {
      track(ANALYTICS_EVENTS.courtQueueStarted, { courts: state.courts.length, rule: courtQueueRuleName(rule), teams: courtQueueTeams(state) })
    } else if (extra?.event === 'result') {
      track(ANALYTICS_EVENTS.courtQueueResult, { courts: state.courts.length })
    } else if (extra?.event === 'end') {
      track(ANALYTICS_EVENTS.courtQueueEnded, { games: state.games.length })
    }
  }, [queue?.version, save])

  return { queue, isLoading, error, saving: save.isPending, apply, refetch }
}
