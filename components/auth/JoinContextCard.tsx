import { useState } from 'react'
import { View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { shared, theme } from '../../constants'
import { peekPendingAction } from '../../utils/pendingAction'
import { eventDateMs } from '../../hooks/event/derive'
import { cityDate, cityTime } from '../../utils/cityTime'
import { formatPrice } from '../../utils/price'

/** "Sun, Nov 15 · 9:00 AM" in the viewer's zone, like the join footer. */
function whenLabel(startsAt: string): string {
  const start = new Date(eventDateMs(startsAt))
  const day = cityDate(start)
  const time = cityTime(start, { hour: 'numeric', minute: '2-digit', hour12: true })
  return `${day} · ${time}`
}

/**
 * On sign-up and sign-in, when a guest got here by tapping Join (#229): which
 * game they're joining (the Sign in | Sign up switch above it is the screen's
 * own, AuthScreen). Renders nothing otherwise. Read once on
 * mount from the saved intent: no request.
 */
export function JoinContextCard() {
  const [pending] = useState(() => peekPendingAction())
  if (!pending) return null

  const spots = pending.spotsLeft
  const spotsLine = spots == null ? null : spots === 0 ? 'Full: you can join the waitlist' : `${spots} ${spots === 1 ? 'spot' : 'spots'} left`

  const details = [whenLabel(pending.startsAt), pending.price ? formatPrice(pending.price) : null, spotsLine].filter(Boolean).join(' · ')

  return (
    <View testID="join-context">
      <View style={shared.joinContextCard}>
        <Text style={shared.joinContextEyebrow}>YOU'RE JOINING</Text>
        <Text style={shared.joinContextTitle} numberOfLines={2} testID="join-context-title">{pending.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
          <Ionicons name="time" size={14} color={theme.colors.timeText} aria-hidden />
          <Text style={shared.joinContextMeta} testID="join-context-details">{details}</Text>
        </View>
      </View>
    </View>
  )
}
