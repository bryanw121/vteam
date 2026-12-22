import React from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { Text } from '../ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Button } from '../Button'
import { APPROVAL_REQUIRED_NOTE, EVENT_FOOTER_COPY, shared, theme } from '../../constants'
import { eventDateMs } from '../../hooks/event'
import { resolveJoinAction } from '../../hooks/event/derive'
import type { AttendanceStatus, HeldSpotFooter } from '../../types'
import type { EventAttendanceApi } from '../../types'
import { formatCents } from '../../utils/price'
import { heldFooter } from '../../utils/payToJoin'
import { useCountdown } from '../../hooks/event/useCountdown'
import { PAY_COPY } from '../../constants/payCopy'
import { NEEDS_CONNECTION_COPY } from '../../constants/copy'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import { cityDate, cityTime } from '../../utils/cityTime'

type Props = {
  /** `events.event_date`; restated above the button so nobody signs up for the wrong time. */
  eventDate: string
  eventStatus: AttendanceStatus
  /** `events.requires_approval`: joins become requests the host approves. Independent of price. */
  requiresApproval: boolean
  attendance: EventAttendanceApi
  /** "Leave game" while attending: the screen opens the leave sheet (#171). Waitlist / request leaves stay one tap. */
  onLeave: () => void
  onAddGuest: () => void
  /** Mobile-web document scroll: pin to the viewport (`fixed`) instead of the screen (`absolute`). */
  docScrollActive: boolean
  bottomInset: number
  onHeightChange: (height: number) => void
  /** Pay to join (#448): Join says the price (the pay sheet opens after). */
  payPriceCents?: number | null
  /** Refund credit (#454): set when a credit pays for this game; Join spends it, no checkout. */
  creditJoinLabel?: string | null
  onJoinWithCredit?: () => void
  /** A held spot not paid yet (Dec 3 2026): "Pay $12 · 9:41" (or "Payment pending") and "Give up spot" instead of "Leave event". */
  payHeld?: HeldSpotFooter | null
  /** A game with a Team pass (Dec 5 2026): Join opens the pass picker instead of joining. */
  onJoinPick?: () => void
  joinPickLabel?: string | null
  /** No free +1 where a Team pass is how a group pays. */
  hideAddGuest?: boolean
}

/** "Pay $12 · 9:41": its own component, so the countdown redraws this button and not the page. */
function HeldPayButton({ held }: { held: HeldSpotFooter }) {
  const footer = heldFooter(held.phase, held.priceCents, useCountdown(held.msLeft))
  return <Button label={footer?.label ?? ''} onPress={held.onPress} style={[shared.evFooterButton, { flex: 1.6 }]} variant={footer?.pending ? 'secondary' : 'primary'} testID="pay-held-button" />
}

/**
 * Sticky RSVP footer on the Details tab: the one button that matches the
 * viewer's state (join / leave / waitlist / request / denied, decided by
 * `resolveJoinAction`), plus the +1 button for attendees and hosts.
 */
export function JoinFooter({ eventDate, eventStatus, requiresApproval, attendance, onLeave, onAddGuest, docScrollActive, bottomInset, onHeightChange, payPriceCents = null, creditJoinLabel = null, onJoinWithCredit, payHeld = null, onJoinPick, joinPickLabel = null, hideAddGuest = false }: Props) {
  const { joining } = attendance
  // Offline (#556): Join, Leave, waitlist and +1 wait for a connection (never queued: a queued join
  // could land in a full or paid game later).
  const offline = useNeedsConnection()
  const action = resolveJoinAction({ ...eventStatus, requiresApproval })
  const signingUp = action === 'join' || action === 'request' || action === 'waitlist' || action === 'rerequest'
  const start = new Date(eventDateMs(eventDate))
  const startLabel = `${cityDate(start)} · ${cityTime(start, { hour: 'numeric', minute: '2-digit', hour12: true })}`
  return (
    <View
      onLayout={e => onHeightChange(e.nativeEvent.layout.height)}
      style={[
        styles.footer,
        { position: (docScrollActive ? 'fixed' : 'absolute') as 'absolute', paddingBottom: Math.max(bottomInset, theme.spacing.md) },
      ]}
    >
      {signingUp && (
        <View testID="join-footer-time" style={styles.signupTime}>
          <Ionicons name="time" size={16} color={theme.colors.timeText} />
          <Text style={styles.signupTimeLabel}>You're signing up for {startLabel}</Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm }}>
        <View style={{ flex: 1 }}>
          {offline ? (
            <Button label={NEEDS_CONNECTION_COPY.action} onPress={() => {}} disabled style={shared.evFooterButton} variant="secondary" testID="join-needs-connection" />
          ) : action === 'leave' && payHeld ? (
            <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
              <HeldPayButton held={payHeld} />
              <Button label={payHeld.giveUpLabel ?? PAY_COPY.giveUp} onPress={onLeave} loading={joining} style={[shared.evFooterButton, { flex: 1 }]} variant="secondary" testID="give-up-spot" />
            </View>
          ) : action === 'leave' ? (
            <Button label={EVENT_FOOTER_COPY.leave} onPress={onLeave} loading={joining} style={shared.evFooterButton} variant="secondary" testID="leave-event" />
          ) : action === 'leave-waitlist' ? (
            <View style={{ gap: theme.spacing.xs }}>
              <Button label={EVENT_FOOTER_COPY.leaveWaitlist} onPress={() => { void attendance.leaveWaitlist() }} loading={joining} style={shared.evFooterButton} variant="secondary" testID="leave-waitlist" />
              <Text style={[shared.caption, { textAlign: 'center' }]}>
                You are #{eventStatus.waitlistPosition} on the waitlist
              </Text>
            </View>
          ) : action === 'cancel-request' ? (
            <View style={{ gap: theme.spacing.xs }}>
              <Button label={EVENT_FOOTER_COPY.cancelRequest} onPress={() => { void attendance.cancelRequest() }} loading={joining} style={shared.evFooterButton} variant="secondary" testID="cancel-request" />
              <Text style={[shared.caption, { textAlign: 'center' }]}>Pending host approval</Text>
            </View>
          ) : action === 'rerequest' ? (
            <View style={{ gap: theme.spacing.xs }}>
              <Button label={EVENT_FOOTER_COPY.requestAgain} onPress={() => { void attendance.rerequest() }} loading={joining} style={shared.evFooterButton} testID="request-again" />
              <Text style={[shared.caption, { textAlign: 'center', color: theme.colors.error }]}>
                Request denied{eventStatus.denialReason ? `: "${eventStatus.denialReason}"` : ''}
              </Text>
            </View>
          ) : action === 'waitlist' ? (
            <Button label={EVENT_FOOTER_COPY.joinWaitlist} onPress={() => { void attendance.joinWaitlist() }} loading={joining} style={shared.evFooterButton} testID="join-waitlist" />
          ) : action === 'request' ? (
            <View style={{ gap: theme.spacing.xs }}>
              <Button label={EVENT_FOOTER_COPY.request} onPress={() => { void attendance.requestToJoin() }} loading={joining} style={shared.evFooterButton} testID="request-join" />
              <Text style={[shared.caption, { textAlign: 'center' }]}>{APPROVAL_REQUIRED_NOTE}</Text>
            </View>
          ) : (
            <Button
              label={creditJoinLabel ?? joinPickLabel ?? (payPriceCents ? `Join · ${formatCents(payPriceCents)}` : EVENT_FOOTER_COPY.join)}
              testID="join-event"
              onPress={() => {
                if (creditJoinLabel && onJoinWithCredit) onJoinWithCredit()
                else if (onJoinPick) onJoinPick()
                else void attendance.join()
              }}
              loading={joining}
              style={shared.evFooterButton}
            />
          )}
        </View>
        {(eventStatus.isAttending || eventStatus.isOwner) && !payHeld && !hideAddGuest && !offline && (
          <TouchableOpacity
            onPress={onAddGuest}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Add a +1 guest"
            style={styles.addGuest}
          >
            <Text style={styles.addGuestText}>+1 guest</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  signupTime: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: theme.spacing.sm },
  signupTimeLabel: { fontFamily: theme.fonts.bodySemiBold, fontWeight: '700', fontSize: theme.font.size.lgs, color: theme.colors.timeText },
  footer: {
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    backgroundColor: theme.colors.background,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  addGuest: {
    minHeight: 52,
    paddingHorizontal: 18,
    borderRadius: theme.radius.full,
    borderWidth: 2,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addGuestText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.lgs, color: theme.colors.text },
})
