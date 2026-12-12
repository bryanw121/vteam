import React from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Text } from '../ui/Text'
import { Spinner } from '../ui/Spinner'
import { shared, theme } from '../../constants'
import { hitV } from '../../utils/hitArea'
import type { EventCardVariant } from '../../types'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import { NEEDS_CONNECTION_COPY } from '../../constants/copy'

type Props = {
  variant: EventCardVariant
  isAttending: boolean
  /** Waitlisted / Requested / Needs approval: a status, not a button (the card opens the event). */
  awaiting: string | null
  loading: boolean
  onToggle: () => void
}

const HIT_HERO = hitV(40)
const HIT_ROW = hitV(28)

/** The card's Join / Going ✓ button (the same word as the event page's footer), or the status pill that replaces it. */
export function RsvpButton({ variant, isAttending, awaiting, loading, onToggle }: Props) {
  const hero = variant === 'hero'
  // Offline (#556): Join / Going stay visible but can't be tapped; nothing is queued.
  const offline = useNeedsConnection()
  const box = hero ? shared.ecRsvpHero : shared.ecRsvpRow
  const text = hero ? shared.ecRsvpTextHero : shared.ecRsvpTextRow
  if (awaiting) {
    return (
      <View style={[box, shared.ecRsvpOff]}>
        <Text style={[text, { color: theme.colors.subtext }]}>{awaiting}</Text>
      </View>
    )
  }
  // Party invite: the phone card's button is a plum ink pill ("I'm in" look).
  const onFill = hero ? theme.colors.text : theme.colors.primary
  // The ink pill inverts with the theme: plum on light, near-white on dark, page colour for its label.
  const onInk = hero ? theme.colors.background : theme.colors.white
  const ink = isAttending ? theme.colors.subtext : onInk
  return (
    <TouchableOpacity
      onPress={e => {
        e.stopPropagation?.()
        onToggle()
      }}
      disabled={loading || offline}
      accessibilityRole="button"
      accessibilityState={{ disabled: loading || offline, busy: loading }}
      accessibilityHint={offline ? NEEDS_CONNECTION_COPY.hint : undefined}
      testID={offline ? 'rsvp-needs-connection' : undefined}
      activeOpacity={0.75}
      // 44-pt tap target around the drawn pill (#386, #388).
      style={hero ? HIT_HERO : HIT_ROW}
    >
      <View style={[box, isAttending ? shared.ecRsvpOff : { backgroundColor: onFill, borderColor: onFill }, offline && { opacity: 0.45 }]}>
        {loading
          ? <Spinner size="small" color={ink} />
          : <Text style={[text, { color: ink }]}>{isAttending ? 'Going ✓' : 'Join'}</Text>}
      </View>
    </TouchableOpacity>
  )
}
