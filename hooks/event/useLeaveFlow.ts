import { useState } from 'react'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { LEAVE_COPY, LEAVE_REASONS } from '../../constants'
import { track } from '../../lib/analytics'
import { toast } from '../../lib/toast'
import { hostWillBeTold, isTournamentEvent, leaveConsequences, leaveDmText, leaveSubtitle } from '../../utils/leaveConsequences'
import { refundOffer } from '../../utils/payRefund'
import type { AttendanceStatus, EventAttendanceApi, EventWithDetails, LeaveConsequence, LeaveReason, PayToJoinApi, RefundChoice, RefundOffer } from '../../types'

/**
 * The leave sheet (#171, #354: out of the screen). Its lines are frozen when it
 * opens, so the optimistic leave doesn't reshuffle them under the spinner; an
 * optional note goes to the host as a DM after a real leave.
 */
export function useLeaveFlow(opts: {
  event: EventWithDetails | undefined
  userId: string | null
  status: AttendanceStatus
  isHostOrCohost: boolean
  iPaid: boolean
  hostName: string
  attendance: EventAttendanceApi
  sendDm: (otherUserId: string, text: string) => Promise<boolean>
  openDm: (otherUserId: string) => Promise<unknown> | void
  /** Pay to join (#448/#454): a player who paid online leaves through leave_paid_game. */
  pay?: Pick<PayToJoinApi, 'hold' | 'link' | 'leavePaid' | 'priceCents'>
  /** On someone's Team pass: "Bryan's team" (the spot goes back to it, Dec 5 2026). */
  teamOf?: string | null
}) {
  const { event, userId, status, isHostOrCohost, iPaid, hostName, attendance, sendDm, openDm, pay } = opts
  const [sheet, setSheet] = useState<{ subtitle: string; lines: LeaveConsequence[]; showReason: boolean; refund: RefundOffer | null } | null>(null)
  const [leavingPaid, setLeavingPaid] = useState(false)

  function open() {
    if (!event) return
    const now = Date.now()
    const refund = isHostOrCohost || !pay ? null : refundOffer(pay.hold, pay.priceCents ?? pay.link?.price_cents ?? null, event.event_date, isTournamentEvent(event), now)
    // Paid online: the sheet's refund choice replaces the "You marked it paid" line.
    const lines = leaveConsequences({ ...event, hostName }, status, { isHostOrCohost, paid: iPaid && !refund, teamOf: opts.teamOf ?? null }, now)
    const within24h = hostWillBeTold(event.event_date, now)
    track(ANALYTICS_EVENTS.leaveSheetShown, { full: status.isFull, within24h, paid: iPaid })
    setSheet({
      subtitle: leaveSubtitle(event.event_date, now),
      lines,
      // Only when the host is told anyway; then a reason gives it context.
      showReason: lines.some(l => l.kind === 'hostNotified') && !!event.created_by && event.created_by !== userId,
      refund,
    })
  }

  function cancel() {
    track(ANALYTICS_EVENTS.leaveCancelled)
    setSheet(null)
  }

  async function confirm(reason: LeaveReason | null, note: string, choice: RefundChoice | null = null) {
    if (!event) return
    track(ANALYTICS_EVENTS.leaveConfirmed, { reason: reason ?? 'none' })
    const text = leaveDmText({
      title: event.title,
      eventDate: event.event_date,
      reasonLabel: LEAVE_REASONS.find(r => r.id === reason)?.label ?? null,
      note,
    })
    let ok: boolean
    if (sheet?.refund && pay) {
      setLeavingPaid(true)
      ok = await pay.leavePaid(choice ?? sheet.refund.defaultChoice, hostName)
      setLeavingPaid(false)
    } else {
      // undefined: the leave failed (useEventAttendance already alerted).
      ok = (await attendance.leave()) !== undefined
    }
    setSheet(null)
    // The note waits for a real leave.
    if (!ok || !text) return
    // The leave stands whatever happens to the message.
    if (!(await sendDm(event.created_by, text))) {
      const hostId = event.created_by
      toast.show({ message: LEAVE_COPY.dmFailed, variant: 'error', duration: 8000, action: { label: LEAVE_COPY.messageHost, onPress: () => { void openDm(hostId) } } })
    }
  }

  return { sheet, open, cancel, confirm, leavingPaid }
}
