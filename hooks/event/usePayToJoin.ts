import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { supabase } from '../../lib/supabase'
import { invalidate, queryKey, useQuery } from '../../lib/query'
import { openCheckout } from '../../lib/openCheckout'
import { clearHoldReminders, scheduleHoldReminders } from '../../lib/payHoldReminders'
import { toast } from '../../lib/toast'
import { track } from '../../lib/analytics'
import { useSession } from '../../contexts/session'
import { ANALYTICS_EVENTS, STALE } from '../../constants'
import { holdMsLeft, holdState, isFreshHold } from '../../utils/payToJoin'
import { aCredit, creditKind } from '../../utils/payRefund'
import { REFUND_COPY } from '../../constants/payCopy'
import { eventKeys } from './keys'
import { fetchPaymentLink } from './paymentLink'
import type { CreditKind, PaymentHoldRow, PaymentLinkRow, PayToJoinApi, RefundChoice } from '../../types'

const db = supabase

export const HOLD_COLUMNS = 'id, event_id, user_id, held_at, expires_at, paid_at, released_at, alt_email, paid_cents, paid_with'

export const payKeys = {
  link: (eventId: string) => queryKey('event', eventId, 'payLink'),
  hold: (eventId: string, userId: string) => queryKey('event', eventId, 'payHold', userId),
  /** Every open hold of the viewer, for the banners (`usePaymentHoldReminders`). */
  open: (userId: string) => queryKey('payHolds', userId),
  /** Credits the viewer has that one game takes (#454). */
  credit: (eventId: string, userId: string) => queryKey('event', eventId, 'payCredit', userId),
}

async function fetchHold(eventId: string, userId: string): Promise<PaymentHoldRow | null> {
  const { data, error } = await db.from('event_payment_holds').select(HOLD_COLUMNS).eq('event_id', eventId).eq('user_id', userId).maybeSingle()
  if (error) throw error
  return (data as PaymentHoldRow | null) ?? null
}

type Options = { eventId: string; isAttending: boolean; title: string; /** Tagged Tournament: takes tournament credits (#454). */ isTournament?: boolean }

/**
 * Pay to join (#448) on the event screen: the game's Squarespace product, the viewer's hold, a
 * countdown, and the checks. The hold is read again every 15 s while it runs (the server's
 * minute job marks it paid), whenever the app or tab comes back to the front, and right after
 * the product page closes; the sheet opens by itself just after joining.
 */
export function usePayToJoin({ eventId, isAttending, title, isTournament = false }: Options): PayToJoinApi {
  const kind = creditKind(isTournament)
  const { userId, session } = useSession()
  const link = useQuery(payKeys.link(eventId), () => fetchPaymentLink(eventId), { staleMs: STALE.detail })
  const linked = !!link.data
  const holdKey = userId && linked ? payKeys.hold(eventId, userId) : null
  const hold = useQuery(holdKey, () => fetchHold(eventId, userId as string), { staleMs: 5_000 })

  // Credits this game takes (its store and kind, #454): only for a linked game and a signed-in player.
  const credit = useQuery(
    linked && userId ? payKeys.credit(eventId, userId) : null,
    async () => {
      const { data, error } = await supabase.rpc('my_credit_for_event' as never, { p_event_id: eventId } as never)
      if (error) throw error
      return (data as unknown as number | null) ?? 0
    },
    { staleMs: STALE.detail },
  )

  const [now, setNow] = useState(() => Date.now())
  const state = holdState(hold.data, now)
  const [checking, setChecking] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const openedFor = useRef<string | null>(null)

  // A hold appears a moment after joining: re-read it when attendance changes.
  useEffect(() => { if (holdKey) void hold.refetch({ force: true }) }, [isAttending, holdKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Open the sheet once, right after the viewer joined.
  useEffect(() => {
    const h = hold.data
    if (h && openedFor.current !== h.id && isFreshHold(h, Date.now())) {
      openedFor.current = h.id
      setSheetOpen(true)
      track(ANALYTICS_EVENTS.payHoldStarted, {})
    }
  }, [hold.data])

  // Tick while held or checking; re-read the hold every 15 s.
  useEffect(() => {
    if (state !== 'held' && state !== 'checking') return
    const tick = setInterval(() => setNow(Date.now()), 1000)
    const poll = setInterval(() => { void hold.refetch({ force: true }) }, 15_000)
    return () => { clearInterval(tick); clearInterval(poll) }
  }, [state]) // eslint-disable-line react-hooks/exhaustive-deps

  const refreshAll = useCallback(async () => {
    await hold.refetch({ force: true })
    invalidate(eventKeys.root(eventId))
    if (userId) invalidate(payKeys.open(userId))
  }, [eventId, userId, hold])

  const checkNow = useCallback(async () => {
    setChecking(true)
    try {
      await supabase.functions.invoke('squarespace-sync', { body: { eventId } })
    } catch {
      // The minute job checks too; the re-read below shows whatever it found.
    } finally {
      await refreshAll()
      setChecking(false)
    }
  }, [eventId, refreshAll])

  // Back in front (the product page closed, the tab came back): check at once.
  useEffect(() => {
    if (state !== 'held' && state !== 'checking') return
    const sub = AppState.addEventListener('change', s => { if (s === 'active') void checkNow() })
    return () => sub.remove()
  }, [state, checkNow])

  // Paid: say so once.
  const prev = useRef(state)
  useEffect(() => {
    if (prev.current !== 'paid' && prev.current !== 'none' && state === 'paid') {
      toast.show({ variant: 'success', message: "Paid. You're in." })
      track(ANALYTICS_EVENTS.payHoldPaid, {})
    }
    if (prev.current !== 'released' && prev.current !== 'none' && state === 'released') track(ANALYTICS_EVENTS.payHoldReleased, {})
    prev.current = state
  }, [state])

  const pay = useCallback(async () => {
    if (!link.data) return
    track(ANALYTICS_EVENTS.payCheckoutOpened, {})
    await openCheckout(link.data.product_url)
    await checkNow()
  }, [link.data, checkNow])

  // The 5- and 1-minute banners, on any screen, while the spot is held.
  useEffect(() => {
    const h = hold.data
    if (!h) return
    if (state === 'held') scheduleHoldReminders(h.id, h.expires_at, title, () => { void pay() }, userId)
    else clearHoldReminders(h.id)
  }, [state, hold.data, title, pay, userId])

  const setAltEmail = useCallback(async (email: string) => {
    const { error } = await supabase.rpc('set_payment_alt_email', { p_event_id: eventId, p_email: email.trim() })
    if (error) {
      toast.error("Couldn't save that email", error)
      return false
    }
    track(ANALYTICS_EVENTS.payAltEmailSet, {})
    await checkNow()
    return true
  }, [eventId, checkNow])

  const afterChange = useCallback(async () => {
    invalidate(eventKeys.root(eventId))
    if (userId) invalidate(payKeys.open(userId))
    if (userId) invalidate(queryKey('payCredits', userId))
    await hold.refetch({ force: true })
  }, [eventId, userId, hold])

  const joinWithCredit = useCallback(async () => {
    const { data, error } = await supabase.rpc('join_with_credit' as never, { p_event_id: eventId } as never)
    await afterChange()
    if (error) { toast.error(REFUND_COPY.joinFailed, error); return false }
    if ((data as unknown as string) === 'attending') {
      toast.show({ variant: 'success', message: REFUND_COPY.joinedWithCredit(aCredit(kind)) })
      track(ANALYTICS_EVENTS.payCreditUsed, {})
    }
    return true
  }, [eventId, afterChange, kind])

  const leavePaid = useCallback(async (choice: RefundChoice, hostName: string) => {
    const { data, error } = await supabase.rpc('leave_paid_game' as never, { p_event_id: eventId, p_choice: choice } as never)
    if (error) { toast.error(REFUND_COPY.leaveFailed, error); return false }
    await afterChange()
    const kind = data as unknown as CreditKind | null
    if (choice === 'credit' && kind) toast.show({ variant: 'success', message: REFUND_COPY.leftCredit(aCredit(kind)) })
    else if (choice === 'refund') toast.show({ variant: 'info', message: REFUND_COPY.leftAsked(hostName) })
    track(ANALYTICS_EVENTS.payLeft, { choice })
    return true
  }, [eventId, afterChange])

  return {
    creditSpots: credit.data ?? null,
    creditKind: kind,
    joinWithCredit,
    leavePaid,
    link: link.data ?? null,
    hold: hold.data ?? null,
    state,
    msLeft: holdMsLeft(hold.data, now),
    email: session?.user?.email ?? null,
    checking,
    sheetOpen,
    openSheet: () => setSheetOpen(true),
    closeSheet: () => setSheetOpen(false),
    pay,
    checkNow,
    setAltEmail,
  }
}
