import React from 'react'
import { View } from 'react-native'
import { Text } from '../ui/Text'
import { JoinFooter } from './JoinFooter'
import { RecapFooter } from './RecapFooter'
import { shared, theme } from '../../constants'
import { CANCEL_GAME_COPY } from '../../constants/copy'
import type { AttendanceStatus, EventAttendanceApi, EventRecapApi, EventWithDetails } from '../../types'

type Props = {
  event: EventWithDetails
  over: boolean
  status: AttendanceStatus
  attendance: EventAttendanceApi
  recap: EventRecapApi
  onLeave: () => void
  onAddGuest: () => void
  onGiveCheers: () => void
  docScrollActive: boolean
  bottomInset: number
  onHeightChange: (height: number) => void
  /** Pay to join (#448): the Squarespace price, shown on Join. */
  payPriceCents?: number | null
  /** Refund credit (#454): "Join · use open play credit" when the viewer has one this game takes. */
  creditJoinLabel?: string | null
  onJoinWithCredit?: () => void
  payHeld?: { label: string; pending: boolean; onPress: () => void; giveUpLabel?: string } | null
  /** A game with a Team pass (Dec 5 2026): Join opens the pass picker. */
  onJoinPick?: () => void
  joinPickLabel?: string | null
  hideAddGuest?: boolean
}

/** The Details tab's bottom bar: Join / Leave while a game is ahead, the recap once it has been played (#227), one line when it was cancelled. */
export function EventFooter(p: Props) {
  if (p.event.cancelled_at) {
    return (
      <View
        testID="cancelled-footer"
        onLayout={e => p.onHeightChange(e.nativeEvent.layout.height)}
        style={[shared.recapFooter, { position: (p.docScrollActive ? 'fixed' : 'absolute') as 'absolute', paddingBottom: Math.max(p.bottomInset, theme.spacing.md) }]}
      >
        <Text style={[shared.caption, { flex: 1, textAlign: 'center', paddingVertical: theme.spacing.sm }]}>{CANCEL_GAME_COPY.footer}</Text>
      </View>
    )
  }
  return p.over ? (
    <RecapFooter
      attended={p.recap.attended}
      onShare={() => { void p.recap.share() }}
      onGiveCheers={p.onGiveCheers}
      sharing={p.recap.sharing}
      docScrollActive={p.docScrollActive}
      bottomInset={p.bottomInset}
      onHeightChange={p.onHeightChange}
    />
  ) : (
    <JoinFooter
      eventDate={p.event.event_date}
      eventStatus={p.status}
      // An explicit host setting; never inferred from price.
      requiresApproval={p.event.requires_approval === true}
      payPriceCents={p.payPriceCents ?? null}
      creditJoinLabel={p.creditJoinLabel ?? null}
      payHeld={p.payHeld ?? null}
      onJoinWithCredit={p.onJoinWithCredit}
      onJoinPick={p.onJoinPick}
      joinPickLabel={p.joinPickLabel ?? null}
      hideAddGuest={p.hideAddGuest ?? false}
      attendance={p.attendance}
      onLeave={p.onLeave}
      onAddGuest={p.onAddGuest}
      docScrollActive={p.docScrollActive}
      bottomInset={p.bottomInset}
      onHeightChange={p.onHeightChange}
    />
  )
}
