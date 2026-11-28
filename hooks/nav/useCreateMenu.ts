import { useCallback, useMemo, useRef, useState } from 'react'
import { Animated } from 'react-native'
import { useRouter } from 'expo-router'
import type { CreateMenuOption } from '../../constants'
import { useRequireSignIn } from '../useRequireSignIn'

/**
 * The "+" create menu (#426): one state for the phone tab bar and the desktop button.
 * Anyone may open it ("Book a court" is public); an option that creates on vteam asks a
 * guest to sign in when picked. `openRef` lets stable callbacks (tab switches) close it.
 */
export function useCreateMenu() {
  const router = useRouter()
  const requireSignIn = useRequireSignIn()
  const [open, setOpen] = useState(false)
  const openRef = useRef(false)
  const anim = useRef(new Animated.Value(0)).current

  const show = useCallback(() => {
    openRef.current = true
    setOpen(true)
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, tension: 120, friction: 8 }).start()
  }, [anim])

  const hide = useCallback(() => {
    openRef.current = false
    Animated.timing(anim, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => setOpen(false))
  }, [anim])

  const toggle = useCallback(() => { if (openRef.current) hide(); else show() }, [hide, show])

  const choose = useCallback((option: CreateMenuOption) => {
    hide()
    if (option.requiresAuth && !requireSignIn()) return
    // After the menu has faded, so the next screen doesn't slide in under it.
    setTimeout(() => router.push(option.path), 160)
  }, [hide, requireSignIn, router])

  /** The "+" turns into an "×" while open. */
  const rotate = useMemo(() => anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }), [anim])
  /** The options rise 12 px as they fade in. */
  const rise = useMemo(() => anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }), [anim])

  return { open, openRef, anim, rotate, rise, show, hide, toggle, choose }
}
