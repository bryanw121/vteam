import { useCallback, useState } from 'react'
import type { LayoutChangeEvent } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { setStatusBarLift } from '../lib/statusBarLift'

/**
 * For a composer pinned to the bottom of a screen (#556): put the returned `onLayout` on its box, and
 * the "You're offline" bar floats above it while the screen is in front and `active`.
 */
export function useLiftStatusBar(active = true): (e: LayoutChangeEvent) => void {
  const [height, setHeight] = useState(0)
  useFocusEffect(useCallback(() => {
    if (!active) return
    setStatusBarLift(height)
    return () => setStatusBarLift(0)
  }, [active, height]))
  return useCallback((e: LayoutChangeEvent) => setHeight(Math.ceil(e.nativeEvent.layout.height)), [])
}
