import { useCallback } from 'react'
import { getQueryData, setQueryData, useFocusRefetch, useMutation, useQuery } from '../../lib/query'
import { track } from '../../lib/analytics'
import { toast } from '../../lib/toast'
import { STALE } from '../../constants'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { BRING_COPY } from '../../constants/bringItems'
import { applyClaim } from '../../utils/bringList'
import { claimBringItem, releaseBringItem } from './actions/api'
import { eventKeys } from './keys'
import { fetchBringList } from './setup/api'
import type { BringItem, Surface } from '../../types'

type Options = {
  /** Read only when the card can show (the Details tab is mounted). */
  enabled?: boolean
  surface?: Surface | null
}

/**
 * What to bring on one event (#256): the list, and claim / release for the
 * viewer. Both writes are optimistic (the button flips at once) and roll back
 * with a toast when the server says no (already covered, game started, left
 * the game).
 */
export function useEventBringList(eventId: string, userId: string | null, opts: Options = {}) {
  const key = eventKeys.bring(eventId, userId)
  const enabled = opts.enabled ?? true
  const query = useQuery<BringItem[]>(key, () => fetchBringList(eventId), { staleMs: STALE.detail, enabled })
  useFocusRefetch(enabled ? key : null)
  const surface = opts.surface ?? 'unknown'

  const optimistic = useCallback((itemId: string, quantity: number) => {
    const prev = getQueryData<BringItem[]>(key)
    if (prev && userId) setQueryData<BringItem[]>(key, applyClaim(prev, itemId, userId, quantity))
    return () => { if (prev) setQueryData<BringItem[]>(key, prev) }
  }, [key, userId])

  const claim = useMutation(
    async (vars: { item: BringItem; quantity: number }) => {
      await claimBringItem(vars.item.id, vars.quantity)
      return true
    },
    {
      onMutate: vars => optimistic(vars.item.id, vars.quantity),
      onSuccess: (_r, vars) => {
        track(ANALYTICS_EVENTS.bringItemClaimed, { surface, required: vars.item.required })
        toast.show({ message: BRING_COPY.claimed(vars.item.label), variant: 'success' })
      },
      onError: (e, vars) => toast.error(BRING_COPY.claimFailed, e, { label: 'Retry', onPress: () => void claim.mutate(vars) }),
      invalidates: [key],
    },
  )

  const release = useMutation(
    async (vars: { item: BringItem }) => {
      await releaseBringItem(vars.item.id)
      return true
    },
    {
      onMutate: vars => optimistic(vars.item.id, 0),
      onSuccess: (_r, vars) => {
        track(ANALYTICS_EVENTS.bringItemReleased, { surface })
        toast.show({
          message: BRING_COPY.released(vars.item.label),
          variant: 'info',
          action: { label: 'Undo', onPress: () => void claim.mutate({ item: vars.item, quantity: Math.max(1, vars.item.claimers.find(c => c.user_id === userId)?.quantity ?? 1) }) },
        })
      },
      onError: e => toast.error(BRING_COPY.claimFailed, e),
      invalidates: [key],
    },
  )

  return {
    items: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    claim: (item: BringItem, quantity = 1) => void claim.mutate({ item, quantity }),
    release: (item: BringItem) => void release.mutate({ item }),
    pending: claim.isPending || release.isPending,
  }
}
