import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, Platform, type LayoutChangeEvent } from 'react-native'
import { TAB_BAR } from '../../constants'
import { tabBarAfterScroll } from '../../utils/navShell'
import type { TabBarHideOptions } from '../../types'

/**
 * The phone tab bar's slide away and back (#426): its measured height (content is padded by
 * it), `setHidden` for screens and the tour, and in document-scroll mode (narrow web) one
 * window scroll listener for every tab, ruled by `tabBarAfterScroll`. A screen that must keep the
 * bar away whatever the page does (Edit profile) hides it with `{ hold: true }`: the scroll
 * listener leaves a held bar alone, and any other call (the screen's own show, a tab switch,
 * the tour) releases it (#791).
 */
export function useHidingTabBar(bottomInset: number, docScrollActive: boolean) {
  const translateY = useRef(new Animated.Value(0)).current
  // Start from the bar's real size, not a guess: content padded by a wrong first height moves once the bar is measured.
  const estimate = TAB_BAR.fade + TAB_BAR.pillHeight + Math.max(bottomInset, 10) + 10
  const naturalHeight = useRef(estimate)
  const [height, setHeight] = useState(estimate)
  const hiddenRef = useRef(false)
  const heldRef = useRef(false)

  const setHidden = useCallback((hidden: boolean, opts?: TabBarHideOptions) => {
    heldRef.current = !!opts?.hold && hidden
    if (hiddenRef.current === hidden) return
    hiddenRef.current = hidden
    Animated.timing(translateY, {
      toValue: hidden ? naturalHeight.current : 0,
      duration: 220,
      useNativeDriver: Platform.OS !== 'web',
    }).start()
  }, [translateY])

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height
    naturalHeight.current = h
    setHeight(h)
  }, [])

  const lastScrollY = useRef(0)
  useEffect(() => {
    if (!docScrollActive || typeof window === 'undefined') return
    const onScroll = () => {
      const y = window.scrollY
      const hidden = tabBarAfterScroll(y, lastScrollY.current, heldRef.current)
      lastScrollY.current = y
      if (hidden !== null) setHidden(hidden)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [docScrollActive, setHidden])

  return { translateY, height, setHidden, onLayout }
}
