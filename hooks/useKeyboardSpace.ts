import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { Dimensions, Keyboard, LayoutAnimation, Platform } from 'react-native'
import * as ReactNative from 'react-native'
import type { KeyboardEvent, KeyboardMetrics, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance, ViewInstance } from 'react-native'
import type { FormScrollInput } from '../types'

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
  return () => { show.remove(); hide.remove() }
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
 *
 * `toBottom`: the view ends at the bottom of the screen, so an iPhone goes by that and doesn't measure.
 * New game is a card that starts 62 pt down the screen (`presentation: 'modal'`), and React Native's measuring
 * leaves that out: Publish was lifted 62 pt too little, and the suggestions bar took its tap (Dec 27 2026).
 */
export function useKeyboardSpace(toBottom = false) {
  const ref = useRef<ViewInstance>(null)
  const top = useRef<number | null>(null)
  const [space, setSpace] = useState(0)

  const measure = useCallback(() => {
    const edge = top.current
    if (edge == null) { setSpace(0); return }
    if (toBottom && IOS()) { setSpace(Math.max(0, Math.round(Dimensions.get('window').height - edge))); return }
    ref.current?.measureInWindow((_x, y, _width, height) => {
      // The keyboard moved again while this was measured, or the view isn't on screen.
      if (top.current !== edge || !height) return
      setSpace(Math.max(0, Math.round(y + height - edge)))
    })
  }, [toBottom])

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

/**
 * How far down a form scrolls when the keyboard comes up, or null to leave it where it is: until its
 * button sits just above the keyboard, but never so far that the field being typed in (its label
 * included, `above`) leaves the top. All in window points except the result, a scroll offset.
 */
export function formScrollFor({ top, bottom, field, button, offset, above }: FormScrollInput): number | null {
  const toButton = button + ROOM - bottom
  const toField = field - above - top
  const move = Math.round(Math.min(toButton, toField))
  return move > 0 ? offset + move : null
}

/**
 * For a short form (sign in): keeps the field, the ones after it and the form's button on screen
 * together while typing. Lifting only the focused field left the password box and Sign in under
 * Android's keyboard (Dec 31 2026). Spread `scrollProps` on the ScrollView, put `formRef` and
 * `onFormLayout` on the form (a direct child of the scroller's content) and `buttonRef` on its button.
 */
export function useFormInView(above: number) {
  const scrollRef = useRef<ScrollViewInstance>(null)
  const formRef = useRef<ViewInstance>(null)
  const buttonRef = useRef<ViewInstance>(null)
  const formTop = useRef(0)

  const show = useCallback(() => {
    const keyboard = Keyboard.isVisible() ? Keyboard.metrics() : undefined
    const field = ReactNative.TextInput.State.currentlyFocusedInput()
    if (!keyboard || !field) return
    scrollRef.current?.measureInWindow((_x, top, _w, height) => {
      formRef.current?.measureInWindow((_fx, formY) => {
        buttonRef.current?.measureInWindow((_bx, buttonY, _bw, buttonHeight) => {
          field.measureInWindow((_ix, fieldY) => {
            const y = formScrollFor({
              top, bottom: Math.min(top + height, keyboardTop(keyboard)), field: fieldY, button: buttonY + buttonHeight,
              // Worked out from where the form is, so a scroll still under way can't put it off.
              offset: top + formTop.current - formY, above,
            })
            if (y != null) scrollRef.current?.scrollTo({ y, animated: true })
          })
        })
      })
    })
  }, [above])

  // The iPhone's scroll view keeps its size (it adds an inset); Android's gets shorter, which onLayout reports.
  useEffect(() => {
    if (!IOS()) return
    const shown = Keyboard.addListener('keyboardDidShow', show)
    return () => shown.remove()
  }, [show])

  const onFormLayout = useCallback((e: LayoutChangeEvent) => { formTop.current = e.nativeEvent.layout.y }, [])
  return { scrollProps: { ref: scrollRef, onLayout: show }, formRef, onFormLayout, buttonRef }
}
