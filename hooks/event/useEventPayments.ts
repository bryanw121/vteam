import { useEffect, useMemo, useRef } from 'react'
import { getQueryData, invalidate, setQueryData, useFocusRefetch, useMutation, useQuery } from '../../lib/query'
import { STALE } from '../../constants'
import { fetchEventPayments, setPaidFlag } from './actions/api'
import { eventKeys } from './keys'
import { reportEventError } from './telemetry'
import { toast } from '../../lib/toast'
import type { EventPaymentRow } from '../../types'

const NONE: EventPaymentRow[] = []

/**
 * The "I've paid" self-toggle (#6). One row in `event_payments` per attendee
 * who says they've paid; the attendee inserts or deletes only their own (RLS),
 * the host and co-hosts can read all of them. Fetched only when the viewer can
 * see something (`enabled`). Toggling is optimistic with rollback.
 */
export function useEventPayments(
  eventId: string,
  userId: string | null,
  opts: { enabled: boolean; onRoster: boolean },
) {
  const key = userId ? eventKeys.payments(eventId, userId) : null
  const query = useQuery(key, () => fetchEventPayments(eventId), { staleMs: STALE.detail, enabled: opts.enabled })
  useFocusRefetch(opts.enabled ? key : null)

  // Leaving the event deletes the row server-side (cascade). Drop our cached
  // copy when the viewer leaves the roster so a re-join doesn't show "paid".
  const wasOnRoster = useRef(opts.onRoster)
  useEffect(() => {
    if (wasOnRoster.current && !opts.onRoster && key) {
      setQueryData<EventPaymentRow[]>(key, prev => (prev ?? NONE).filter(r => r.user_id !== userId))
      invalidate(key)
    }
    wasOnRoster.current = opts.onRoster
  }, [opts.onRoster, key, userId])

  const rows = query.data ?? NONE
  const paidUserIds = useMemo(() => new Set(rows.filter(r => !r.refunded).map(r => r.user_id)), [rows])
  const refundedUserIds = useMemo(() => new Set(rows.filter(r => r.refunded).map(r => r.user_id)), [rows])
  const iPaid = !!userId && paidUserIds.has(userId)

  const toggle = useMutation(
    async (paid: boolean) => {
      if (!userId) throw new Error('Sign in to continue.')
      await setPaidFlag(eventId, userId, paid)
    },
    {
      onMutate: paid => {
        if (!key || !userId) return
        const prev = getQueryData<EventPaymentRow[]>(key) ?? NONE
        const without = prev.filter(r => r.user_id !== userId)
        setQueryData<EventPaymentRow[]>(key, paid ? [...without, { user_id: userId, refunded: false }] : without)
        return () => setQueryData<EventPaymentRow[]>(key, prev)
      },
      onError: e => {
        reportEventError(eventId, userId, 'payments.toggle', e)
        toast.error("Couldn't save", e)
      },
    },
  )

  return {
    paidUserIds,
    refundedUserIds,
    iPaid,
    loading: query.isLoading,
    setPaid: (paid: boolean) => { void toggle.mutate(paid) },
    saving: toggle.isPending,
    refetch: () => query.refetch({ force: true }),
  }
}
