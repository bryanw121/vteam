import { useEffect, useState } from 'react'
import { Dimensions, Platform } from 'react-native'
import { keyboardTop, onKeyboard } from '../useKeyboardSpace'

/**
 * How much of the bottom of the window the on-screen keyboard covers while `active` (native only;
 * web lets the browser resize the viewport). Resets to 0 when inactive. On Android the keyboard's
 * own height leaves out the navigation buttons under it (Dec 21 2026: the comment box sat 48 pt low).
 */
export function useKeyboardInset(active: boolean): number {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    if (!active) {
      setInset(0)
      return
    }
    if (Platform.OS === 'web') return
    const stop = onKeyboard(e => setInset(e ? Math.max(0, Dimensions.get('window').height - keyboardTop(e.endCoordinates)) : 0))
    return () => {
      stop()
      setInset(0)
    }
  }, [active])
  return inset
}
