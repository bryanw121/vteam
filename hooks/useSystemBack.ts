import { useEffect, useRef } from 'react'
import { BackHandler, Platform } from 'react-native'
import { useIsFocused } from 'expo-router'

/**
 * Android's Back button or gesture, while this screen is the one in front. `handler` does what the
 * screen's own Back does and returns true; false leaves it to the system (the stack goes back). A
 * screen whose Back changes something in place (a step, a question first) needs this: the system's
 * Back otherwise leaves it. Nothing on iPhone and web, which have no such button.
 */
export function useSystemBack(handler: () => boolean): void {
  const focused = useIsFocused()
  const latest = useRef(handler)
  latest.current = handler
  useEffect(() => {
    if (Platform.OS !== 'android' || !focused) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => latest.current())
    return () => sub.remove()
  }, [focused])
}
