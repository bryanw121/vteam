import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { Dimensions, Keyboard, LayoutAnimation, Platform } from 'react-native'
import * as ReactNative from 'react-native'
import type { KeyboardEvent, KeyboardMetrics, NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance, ViewInstance } from 'react-native'

const IOS = () => Platform.OS === 'ios'

/**
 * Where the keyboard's top edge is, from the top of the window. On Android its `height` leaves out
 * the navigation buttons it also covers, so the edge is what to go by. iPhones with Prefer
 * Cross-Fade Transitions report 0 for it.
 */
export function keyboardTop({ screenY, height }: KeyboardMetrics): number {
  return IOS() && screenY === 0 ? Dimensions.get('window').height - height : screenY
}

/** Calls back when the keyboard comes up or changes size, and with null when it goes. Phones only (useKeyboardSpace.web.ts does nothing). */
export function onKeyboard(callback: (e: KeyboardEvent | null) => void): () => void {
  const show = Keyboard.addListener(IOS() ? 'keyboardWillShow' : 'keyboardDidShow', callback)
  const hide = Keyboard.addListener(IOS() ? 'keyboardWillHide' : 'keyboardDidHide', () => callback(null))
  // The iPhone's keyboard gets taller while it is up (its suggestions bar, another language) and says so
  // only here: the bar sat over Publish and took the tap (Dec 27 2026). It also says so on its way out,
  // with its top at the bottom of the screen: that is keyboardWillHide's to report.
  const resize = IOS() ? Keyboard.addListener('keyboardWillChangeFrame', e => {
    if (keyboardTop(e.endCoordinates) < Dimensions.get('screen').height) callback(e)
  }) : null
  return () => { show.remove(); hide.remove(); resize?.remove() }
}

/** Whether the on-screen keyboard is up (phones only): the room kept for the home bar isn't needed then. */
export function useKeyboardUp(): boolean {
  const [up, setUp] = useState(() => Keyboard.isVisible())
  useEffect(() => onKeyboard(e => setUp(!!e)), [])
  return up
}

/**
 * How much of a view the keyboard covers, measured from the view and the keyboard's real edge.
 * Nothing is added twice where the system already shrank the window: the view then ends above the
 * keyboard. The view must keep its own size when `space` changes (put it in as bottom padding).
 */
export function useKeyboardSpace() {
  const ref = useRef<ViewInstance>(null)
  const top = useRef<number | null>(null)
  const [space, setSpace] = useState(0)

  const measure = useCallback(() => {
    const edge = top.current
    if (edge == null) { setSpace(0); return }
    ref.current?.measureInWindow((_x, y, _width, height) => {
      // The keyboard moved again while this was measured, or the view isn't on screen.
      if (top.current !== edge || !height) return
      setSpace(Math.max(0, Math.round(y + height - edge)))
    })
  }, [])

  useEffect(() => {
    const open = Keyboard.isVisible() ? Keyboard.metrics() : undefined
    if (open) { top.current = keyboardTop(open); measure() }
    return onKeyboard(e => {
      top.current = e ? keyboardTop(e.endCoordinates) : null
      // Move with the iPhone's keyboard, as KeyboardAvoidingView does.
      if (IOS() && e?.duration) {
        LayoutAnimation.configureNext({ duration: Math.max(10, e.duration), update: { duration: Math.max(10, e.duration), type: LayoutAnimation.Types.keyboard } })
      }
      measure()
    })
  }, [measure])

  return { ref, space, onLayout: measure }
}

/** Space kept under the field. */
const ROOM = 24

/**
 * For a scroller that gets shorter when the keyboard comes up (a sheet): scrolls the field being
 * typed in back into view. Spread `scrollProps` on the ScrollView. Phones only
 * (useKeyboardSpace.web.ts only passes `given` on). `given`: the screen's own ref to that ScrollView.
 */
export function useFieldInView(given?: RefObject<ScrollViewInstance | null>) {
  const own = useRef<ScrollViewInstance>(null)
  const ref = given ?? own
  const offset = useRef(0)
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => { offset.current = e.nativeEvent.contentOffset.y }, [])
  const onLayout = useCallback(() => {
    if (!Keyboard.isVisible()) return
    const scroller = ref.current
    const field = ReactNative.TextInput.State.currentlyFocusedInput()
    if (!scroller || !field) return
    field.measureInWindow((_x, fieldY, _w, fieldHeight) => {
      scroller.measureInWindow((_sx, y, _sw, height) => {
        const hidden = fieldY + fieldHeight + ROOM - (y + height)
        if (hidden > 0) scroller.scrollTo({ y: offset.current + hidden, animated: true })
      })
    })
  }, [ref])
  return { scrollProps: { ref, onScroll, onLayout, scrollEventThrottle: 64 } }
}
