import { useCallback, useEffect, useRef, useState } from 'react'
import { getQueryData, setQueryData, useMutation, useQuery } from '../../lib/query'
import { STALE } from '../../constants'
import type { Cheer, CheerType, PendingCheer } from '../../types'
import { fetchMyCheers, revokeAllCheers, revokeCheer, sendCheers } from './actions/api'
import { eventKeys } from './keys'
import { cheerTap, isCheer } from './rules'
import { reportEventError } from './telemetry'
import { toast } from '../../lib/toast'


const NO_CHEERS: Cheer[] = []

/**
 * The viewer's cheers for one event: what they've already given (cached under
 * `event:<id>:cheers:<userId>`, fetched only when `enabled` — i.e. the Cheers
 * tab is open on an ended event), what they've staged, and submit / revoke /
 * reset. Revoke and reset are optimistic with rollback.
 */
export function useEventCheers(eventId: string, userId: string | null, enabled: boolean) {
  const key = userId ? eventKeys.myCheers(eventId, userId) : null
  const given = useQuery(key, () => fetchMyCheers(eventId, userId as string), {
    staleMs: STALE.detail,
    enabled: enabled && !!userId,
  })
  const myCheersGiven = given.data ?? NO_CHEERS

  const [pendingCheers, setPendingCheers] = useState<PendingCheer[]>([])
  const [selectedCheerType, setSelectedCheerType] = useState<CheerType | null>(null)
  const [cheersSent, setCheersSent] = useState(false)
  const [cheerSubmitError, setCheerSubmitError] = useState<string | null>(null)
  const sentTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (sentTimer.current) clearTimeout(sentTimer.current) }, [])

  /** Replace the cached list; returns the previous one for rollback. */
  const writeGiven = (fn: (prev: Cheer[]) => Cheer[]): Cheer[] => {
    const prev = (key && getQueryData<Cheer[]>(key)) || NO_CHEERS
    if (key) setQueryData<Cheer[]>(key, fn(prev))
    return prev
  }

  const revoke = useMutation(
    (c: PendingCheer) => revokeCheer(eventId, userId as string, c),
    {
      onMutate: c => {
        const removed = myCheersGiven.find(k => isCheer(k, c.receiverId, c.cheerType))
        writeGiven(prev => prev.filter(k => !isCheer(k, c.receiverId, c.cheerType)))
        return () => { if (removed) writeGiven(prev => [...prev, removed]) }
      },
      onError: e => { toast.error("Couldn't save your cheers", e) },
    },
  )

  const submit = useMutation(
    async (rows: PendingCheer[]) => {
      if (!userId) throw new Error('Sign in to continue.')
      return sendCheers(eventId, userId, rows)
    },
    {
      onMutate: () => { setCheerSubmitError(null) },
      onSuccess: inserted => {
        writeGiven(prev => [...prev, ...inserted])
        setPendingCheers([])
        setCheersSent(true)
        if (sentTimer.current) clearTimeout(sentTimer.current)
        sentTimer.current = setTimeout(() => setCheersSent(false), 3000)
      },
      onError: e => {
        reportEventError(eventId, userId, 'submitCheers', e)
        setCheerSubmitError(e.message)
      },
    },
  )

  const reset = useMutation(
    () => revokeAllCheers(eventId, userId as string),
    {
      onMutate: () => {
        const snapshot = writeGiven(() => [])
        return () => { writeGiven(() => snapshot) }
      },
      onError: e => { toast.error("Couldn't save your cheers", e) },
    },
  )

  /** Toggle a cheer: pending → unstage; submitted → revoke; else → stage (up to the cap). */
  function toggleCheer(receiverId: string, cheerType: CheerType) {
    if (!userId) return
    const tap = cheerTap(pendingCheers, myCheersGiven, receiverId, cheerType)
    if (tap === 'unstage') {
      setPendingCheers(prev => prev.filter(p => !(p.receiverId === receiverId && p.cheerType === cheerType)))
    } else if (tap === 'revoke') {
      void revoke.mutate({ receiverId, cheerType })
    } else if (tap === 'stage') {
      setPendingCheers(prev => [...prev, { receiverId, cheerType }])
    }
  }

  function submitCheers() {
    if (!userId || pendingCheers.length === 0) return
    void submit.mutate(pendingCheers)
  }

  function resetCheers() {
    if (!userId || (myCheersGiven.length === 0 && pendingCheers.length === 0)) return
    setPendingCheers([])
    if (myCheersGiven.length > 0) void reset.mutate(undefined)
  }

  /** Leaving the Cheers tab drops the staged picks and the open category. */
  const clearDraft = useCallback(() => {
    setSelectedCheerType(null)
    setPendingCheers([])
  }, [])

  return {
    cheersLoading: given.isLoading,
    myCheersGiven,
    pendingCheers,
    selectedCheerType,
    setSelectedCheerType,
    cheersSent,
    cheerSubmitError,
    submittingCheers: submit.isPending,
    toggleCheer,
    submitCheers,
    resetCheers,
    clearDraft,
  }
}

