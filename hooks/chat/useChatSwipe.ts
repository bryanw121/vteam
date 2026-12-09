import { createContext, useContext, useMemo, useRef, useState } from 'react'
import { Animated, PanResponder } from 'react-native'
import type { PanResponderCallbacks } from 'react-native'
import { claimsTimeSwipe, revealOffset } from '../../utils/chatSwipe'
import type { ChatReveal } from '../../types'

/**
 * The chat room's swipe: `offset` is 0 at rest, down to -SWIPE_REVEAL with the times fully shown;
 * `active` is true from the start of a swipe until it has sprung back, and the times are only drawn
 * then (at rest they'd sit past the screen's edge).
 */
export const ChatRevealContext = createContext<ChatReveal | null>(null)

export function useChatReveal(): ChatReveal | null {
  return useContext(ChatRevealContext)
}

/**
 * The gesture, apart from React so it can be tested. Only a spring-back that finished hides the
 * times: a quick second swipe interrupts the last one's spring-back, whose end then said "done" and
 * hid the times under the finger (Dec 8 2026).
 */
export function chatSwipeHandlers(offset: Animated.Value, setActive: (on: boolean) => void): PanResponderCallbacks {
  const settle = () => Animated.spring(offset, { toValue: 0, useNativeDriver: false, bounciness: 0, speed: 18 })
    .start(({ finished }) => { if (finished) setActive(false) })
  return {
    onMoveShouldSetPanResponder: (_e, g) => claimsTimeSwipe(g.dx, g.dy),
    onPanResponderGrant: () => setActive(true),
    onPanResponderMove: (_e, g) => offset.setValue(revealOffset(g.dx)),
    onPanResponderRelease: settle,
    onPanResponderTerminate: settle,
    // While the times are out, keep the gesture: a vertical drift mustn't hand it to the list.
    onPanResponderTerminationRequest: () => false,
  }
}

/** Spread `panHandlers` on the view around the message list, and provide `reveal` to the bubbles. */
export function useChatSwipe() {
  const offset = useRef(new Animated.Value(0)).current
  const [active, setActive] = useState(false)
  const panHandlers = useMemo(() => PanResponder.create(chatSwipeHandlers(offset, setActive)).panHandlers, [offset])
  const reveal = useMemo(() => ({ offset, active }), [offset, active])
  return { reveal, panHandlers }
}
