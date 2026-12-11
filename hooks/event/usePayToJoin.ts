import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { supabase } from '../../lib/supabase'
import { invalidate, queryKey, useQuery } from '../../lib/query'
import { openCheckout } from '../../lib/openCheckout'
import { clearHoldReminders, scheduleHoldReminders } from '../../lib/payHoldReminders'
import { holdDeadlineFor } from '../../lib/payHoldDeadline'
import { markCheckoutOpened, wasCheckoutOpened } from '../../lib/payCheckoutMemory'
import { toast } from '../../lib/toast'
import { track } from '../../lib/analytics'
import { useSession } from '../../contexts/session'
import { ANALYTICS_EVENTS, STALE } from '../../constants'
import { HOLD_RECHECK_FOR_MS, HOLD_RECHECK_MS, countdownMsLeft, holdLengthMs, holdState, nextCountdownTick, isFreshHold, needsHoldRecheck, payPhase } from '../../utils/payToJoin'
import { REFUND_COPY } from '../../constants/payCopy'
import { eventKeys } from './keys'
import { fetchPaymentLink, fetchTeamPass } from './paymentLink'
import { PLUS_ONE_COPY, TEAM_COPY } from '../../constants/payCopy'
import { PROFILE_BRIEF } from '../../constants/selects'
import type { PaymentHoldRow, PayToJoinApi, ProfileBrief, RefundChoice, TeamSpot } from '../../types'

const db = supabase

export const HOLD_COLUMNS = 'id, event_id, user_id, held_at, expires_at, paid_at, released_at, left_at, alt_email, paid_cents, paid_with, spots'

export const payKeys = {
  link: (eventId: string) => queryKey('event', eventId, 'payLink'),
  hold: (eventId: string, userId: string) => queryKey('event', eventId, 'payHold', userId),
  /** Every open hold of the viewer, for the banners (`usePaymentHoldReminders`). */
  open: (userId: string) => queryKey('payHolds', userId),
  /** Credits the viewer has that one game takes (#454). */
  credit: (eventId: string, userId: string) => queryKey('event', eventId, 'payCredit', userId),
  /** The game's Team pass (Dec 5 2026). */
  team: (eventId: string) => queryKey('event', eventId, 'payTeam'),
  /** The viewer's teammate spots on one hold. */
  spots: (holdId: string) => queryKey('payTeamSpots', holdId),
}

/** The team's spots: VTeam players first (in the order they joined), then names and open spots. */
async function fetchTeamSpots(holdId: string): Promise<TeamSpot[]> {
  const [names, players] = await Promise.all([
    db.from('event_guests').select('id, first_name').eq('pass_hold_id', holdId).order('joined_at').order('id'),
    db.from('event_attendees').select(`user_id, joined_at, profiles!event_attendees_user_id_fkey(${PROFILE_BRIEF})`).eq('pass_hold_id', holdId).order('joined_at'),
  ])
  if (names.error) throw names.error
  if (players.error) throw players.error
  const playerRows = (players.data ?? []) as unknown as { user_id: string; profiles: ProfileBrief | null }[]
  return [
    ...playerRows.map(p => ({ id: p.user_id, first_name: p.profiles?.first_name ?? p.profiles?.username ?? 'Player', kind: 'player' as const, player: p.profiles })),
    ...((names.data ?? []) as { id: string; first_name: string }[]).map(g => ({ ...g, kind: 'name' as const })),
  ]
}

export async function fetchHold(eventId: string, userId: string): Promise<PaymentHoldRow | null> {
  const { data, error } = await db.from('event_payment_holds').select(HOLD_COLUMNS).eq('event_id', eventId).eq('user_id', userId).maybeSingle()
  if (error) throw error
  return (data as PaymentHoldRow | null) ?? null
}

/** Whether the game is paid on Squarespace (the same cached read as `usePayToJoin`'s). */
export function usePaymentLinked(eventId: string): boolean {
  const link = useQuery(payKeys.link(eventId), () => fetchPaymentLink(eventId), { staleMs: STALE.detail })
  return !!link.data
}

type Options = { eventId: string; isAttending: boolean; title: string }

/**
 * Pay to join (#448) on the event screen: the game's Squarespace product, the viewer's hold, a
 * countdown, and the checks. The hold is read again every 15 s while it runs (the server's
 * minute job marks it paid), whenever the app or tab comes back to the front, and right after
 * the product page closes; the sheet opens by itself just after joining.
 */
export function usePayToJoin({ eventId, isAttending, title }: Options): PayToJoinApi {
  const { userId, session } = useSession()
  const link = useQuery(payKeys.link(eventId), () => fetchPaymentLink(eventId), { staleMs: STALE.detail })
  const linked = !!link.data
  const holdKey = userId && linked ? payKeys.hold(eventId, userId) : null
  const hold = useQuery(holdKey, () => fetchHold(eventId, userId as string), { staleMs: 5_000 })
  const team = useQuery(linked ? payKeys.team(eventId) : null, () => fetchTeamPass(eventId), { staleMs: STALE.detail })
  const isTeam = (hold.data?.spots ?? 1) > 1 && !hold.data?.released_at && !hold.data?.left_at
  const spotsKey = isTeam && hold.data ? payKeys.spots(hold.data.id) : null
  const spots = useQuery(spotsKey, () => fetchTeamSpots(hold.data?.id as string), { staleMs: STALE.detail })
  const priceCents = isTeam && team.data ? team.data.price_cents : link.data?.price_cents ?? null
  const productUrl = isTeam && team.data ? team.data.product_url : link.data?.product_url ?? null
  const [passSheetOpen, setPassSheetOpen] = useState(false)

  // Open play credits this game takes (its store; none for a tournament, #454): linked games, signed-in players.
  const credit = useQuery(
    linked && userId ? payKeys.credit(eventId, userId) : null,
    async () => {
      const { data, error } = await supabase.rpc('my_credit_for_event' as never, { p_event_id: eventId } as never)
      if (error) throw error
      return (data as unknown as number | null) ?? 0
    },
    { staleMs: STALE.detail },
  )
  // The credits there that expire first (Dec 5 2026): the note says so when it's within 30 days.
  const creditExpiry = useQuery(
    userId && (credit.data ?? 0) > 0 ? queryKey('payCredits', userId, 'expiry', eventId) : null,
    async () => {
      const { data, error } = await supabase.rpc('my_credit_expiry_for_event' as never, { p_event_id: eventId } as never)
      if (error) throw error
      const row = ((data as unknown as { expires_at: string; credits: number }[] | null) ?? [])[0]
      return row ?? null
    },
    { staleMs: STALE.detail },
  )

  // Redrawn by the countdown's ticks; the time itself is read on every draw, so a hold that arrives
  // after the screen sat open never shows more than its length (Dec 6 2026: "10:12" for a moment).
  const [, setTick] = useState(0)
  const now = Date.now()
  const deadline = hold.data ? holdDeadlineFor(hold.data, now) : null
  const state = holdState(hold.data, now, deadline)
  const [checking, setChecking] = useState(false)
  // Opened the checkout for this hold: "Payment pending" from then on, never Pay again.
  const [checkoutHold, setCheckoutHold] = useState<string | null>(null)
  const holdId = hold.data?.id ?? null
  const checkoutOpened = !!holdId && (checkoutHold === holdId || wasCheckoutOpened(holdId))
  const phase = payPhase(state, checkoutOpened)
  const [sheetOpen, setSheetOpen] = useState(false)
  const openedFor = useRef<string | null>(null)

  // A hold appears a moment after joining: re-read it when attendance changes, and keep looking
  // while the player shows as in but no live hold has been read (Join shows them in before the
  // server has saved it).
  useEffect(() => { if (holdKey) void hold.refetch({ force: true }) }, [isAttending, holdKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const recheck = !!holdKey && needsHoldRecheck(isAttending, hold.data)
  useEffect(() => {
    if (!recheck) return
    const started = Date.now()
    const timer = setInterval(() => {
      if (Date.now() - started > HOLD_RECHECK_FOR_MS) { clearInterval(timer); return }
      void hold.refetch({ force: true })
    }, HOLD_RECHECK_MS)
    return () => clearInterval(timer)
  }, [recheck]) // eslint-disable-line react-hooks/exhaustive-deps

  // Open the sheet once, right after the viewer joined.
  useEffect(() => {
    const h = hold.data
    if (h && openedFor.current !== h.id && isFreshHold(h, Date.now())) {
      openedFor.current = h.id
      setSheetOpen(true)
      track(ANALYTICS_EVENTS.payHoldStarted, {})
    }
  }, [hold.data])

  // Tick on each second of the countdown while held or checking; re-read the hold every 15 s.
  useEffect(() => {
    if (state !== 'held' && state !== 'checking') return
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      timer = setTimeout(() => { setTick(t => t + 1); schedule() }, nextCountdownTick((deadline ?? 0) - Date.now()))
    }
    schedule()
    const poll = setInterval(() => { void hold.refetch({ force: true }) }, 15_000)
    return () => { clearTimeout(timer); clearInterval(poll) }
  }, [state, deadline]) // eslint-disable-line react-hooks/exhaustive-deps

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
    if (!productUrl) return
    track(ANALYTICS_EVENTS.payCheckoutOpened, { team: isTeam })
    if (holdId) { markCheckoutOpened(holdId); setCheckoutHold(holdId) }
    await openCheckout(productUrl)
    await checkNow()
  }, [productUrl, checkNow, holdId, isTeam])

  // The 5- and 1-minute banners, on any screen, while the spot is held.
  useEffect(() => {
    const h = hold.data
    if (!h) return
    // No "pay now" banners once they've gone to pay: the order is on its way.
    if (state === 'held' && !checkoutOpened) scheduleHoldReminders(h.id, new Date(deadline ?? Date.parse(h.expires_at)).toISOString(), title, () => { void pay() }, userId)
    else clearHoldReminders(h.id)
  }, [state, hold.data, title, pay, userId, checkoutOpened, deadline])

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
      toast.show({ variant: 'success', message: REFUND_COPY.joinedWithCredit })
      track(ANALYTICS_EVENTS.payCreditUsed, {})
    }
    return true
  }, [eventId, afterChange])

  const leavePaid = useCallback(async (choice: RefundChoice, hostName: string) => {
    const { data, error } = await supabase.rpc('leave_paid_game' as never, { p_event_id: eventId, p_choice: choice } as never)
    if (error) { toast.error(REFUND_COPY.leaveFailed, error); return false }
    await afterChange()
    const credits = data as unknown as number
    if (choice === 'credit' && credits === 1) toast.show({ variant: 'success', message: REFUND_COPY.leftCredit })
    else if (choice === 'credit' && credits > 1) toast.show({ variant: 'success', message: REFUND_COPY.leftCredits(credits) })
    else if (choice === 'refund') toast.show({ variant: 'info', message: REFUND_COPY.leftAsked(hostName) })
    track(ANALYTICS_EVENTS.payLeft, { choice })
    return true
  }, [eventId, afterChange])

  const joinTeam = useCallback(async (names: string[]) => {
    const { error } = await supabase.rpc('join_with_team_pass' as never, { p_event_id: eventId, p_names: names } as never)
    await afterChange()
    if (error) { toast.error(TEAM_COPY.joinFailed, error); return false }
    track(ANALYTICS_EVENTS.payTeamHeld, { spots: team.data?.spots ?? 0, named: names.filter(n => n.trim()).length })
    setPassSheetOpen(false)
    return true
  }, [eventId, afterChange, team.data])

  const renameSpot = useCallback(async (spotId: string, name: string) => {
    const { error } = await supabase.rpc('set_team_spot_name' as never, { p_guest_id: spotId, p_name: name } as never)
    if (error) { toast.error(TEAM_COPY.saveFailed, error); return false }
    if (spotsKey) await spots.refetch({ force: true })
    invalidate(eventKeys.root(eventId))
    track(ANALYTICS_EVENTS.payTeamSpotNamed, { cleared: !name.trim() })
    return true
  }, [eventId, spotsKey, spots])

  const setSpotPlayer = useCallback(async (spotId: string, playerId: string) => {
    const { error } = await supabase.rpc('set_team_spot_player', { p_guest_id: spotId, p_user_id: playerId })
    if (error) { toast.error(PLUS_ONE_COPY.addFailed, error); return false }
    if (spotsKey) await spots.refetch({ force: true })
    invalidate(eventKeys.root(eventId))
    track(ANALYTICS_EVENTS.payTeamSpotPlayer, {})
    toast.show({ variant: 'success', message: PLUS_ONE_COPY.added })
    return true
  }, [eventId, spotsKey, spots])

  const removeSpotPlayer = useCallback(async (playerId: string) => {
    const { error } = await supabase.rpc('remove_added_player', { p_event_id: eventId, p_user_id: playerId })
    if (error) { toast.error(PLUS_ONE_COPY.removeFailed, error); return false }
    if (spotsKey) await spots.refetch({ force: true })
    invalidate(eventKeys.root(eventId))
    return true
  }, [eventId, spotsKey, spots])

  const creditSpot = useCallback(async (spotId: string) => {
    const { error } = await supabase.rpc('credit_team_spot' as never, { p_guest_id: spotId } as never)
    if (error) { toast.error(TEAM_COPY.creditFailed, error); return false }
    await afterChange()
    if (spotsKey) await spots.refetch({ force: true })
    track(ANALYTICS_EVENTS.payTeamSpotCredited, {})
    toast.show({ variant: 'success', message: TEAM_COPY.credited })
    return true
  }, [afterChange, spotsKey, spots])

  return {
    creditSpot,
    setSpotPlayer,
    removeSpotPlayer,
    teamPass: team.data ?? null,
    isTeam,
    priceCents,
    teamSpots: spots.data ?? [],
    joinTeam,
    renameSpot,
    passSheetOpen,
    openPassSheet: () => setPassSheetOpen(true),
    closePassSheet: () => setPassSheetOpen(false),
    creditSpots: credit.data ?? null,
    creditSoonest: creditExpiry.data ?? null,
    joinWithCredit,
    leavePaid,
    link: link.data ?? null,
    hold: hold.data ?? null,
    state,
    phase,
    msLeft: hold.data ? countdownMsLeft(deadline, now, holdLengthMs(hold.data)) : 0,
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
