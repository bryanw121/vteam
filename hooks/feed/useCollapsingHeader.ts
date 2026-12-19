import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { COLLAPSED_BAR_HEIGHT, HEADER_SLIDE_MS, clampOrigin, feedScrollY, headerAway, headerHeightChanged, headerSlide, hiddenAfterResize, nextHidden, scrollDirection, snapTarget } from '../../utils/collapsingHeader'

/**
 * The Events header that collapses with the feed on phones (Dec 5 2026; rules in
 * `utils/collapsingHeader.ts`). The movement runs on the native driver: the list's scroll drives a
 * `diffClamp`, so the header follows the finger with no JS on the way. JS keeps a copy of the same
 * number (`nextHidden`) only to finish a half-way move when the scroll stops and to bring the header
 * back on request (a picked day, a tour step), by animating `nudge`, which the clamp adds to the scroll.
 */
export function useCollapsingHeader() {
  const [height, setHeight] = useState(0)
  const scrollY = useRef(new Animated.Value(0)).current
  const nudge = useRef(new Animated.Value(0)).current
  const nudgeTotal = useRef(0)
  const hiddenNow = useRef(0)
  const lastY = useRef(0)
  const direction = useRef(0)
  const heightRef = useRef(0)
  heightRef.current = height
  // Fully away: hidden from screen readers (state changes only when it crosses the line).
  const [away, setAway] = useState(false)
  const noteHidden = useCallback((h: number) => {
    hiddenNow.current = h
    const next = headerAway(h, heightRef.current)
    setAway(prev => (prev === next ? prev : next))
  }, [])
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Points of the header scrolled away, 0..height, computed natively from the scroll. A clamp starts at
  // its input's value, so a new one (a new height) takes off where the feed is, less what is hidden now:
  // without that, a header that changed height mid-feed (a banner arriving or dismissed) vanished.
  const hidden = useMemo((): Animated.AnimatedInterpolation<number> | Animated.Value | Animated.AnimatedDiffClamp => {
    if (height <= 0) return new Animated.Value(0)
    const y = scrollY.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolateLeft: 'clamp' })
    const origin = clampOrigin(lastY.current, nudgeTotal.current, hiddenNow.current)
    return Animated.diffClamp(Animated.add(Animated.add(y, nudge), -origin), 0, height)
  }, [height, scrollY, nudge])

  const translateY = useMemo(() => Animated.multiply(hidden, -1), [hidden])
  const barOpacity = useMemo(() => {
    const start = Math.max(0, height - 40)
    return (hidden as Animated.Value).interpolate({ inputRange: [start, Math.max(start + 1, height)], outputRange: [0, 1], extrapolate: 'clamp' })
  }, [hidden, height])

  /** Slide the header to `target` points hidden (0 = fully shown). */
  const slideTo = useCallback((target: number) => {
    const delta = target - hiddenNow.current
    if (delta === 0) return
    nudgeTotal.current += delta
    noteHidden(target)
    Animated.timing(nudge, {
      toValue: nudgeTotal.current,
      duration: HEADER_SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start()
  }, [nudge, noteHidden])

  const reveal = useCallback(() => { slideTo(0) }, [slideTo])

  const settle = useCallback(() => {
    const target = snapTarget(hiddenNow.current, heightRef.current, lastY.current, direction.current)
    if (target !== null) slideTo(target)
  }, [slideTo])

  const onScroll = useMemo(() => Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    {
      useNativeDriver: true,
      listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const y = feedScrollY(e.nativeEvent.contentOffset.y)
        direction.current = scrollDirection(direction.current, y - lastY.current)
        noteHidden(nextHidden(hiddenNow.current, y - lastY.current, heightRef.current))
        lastY.current = y
      },
    },
  ), [scrollY, noteHidden])

  // A lifted finger with no fling settles at once; a fling settles when it stops.
  const onScrollEndDrag = useCallback(() => {
    if (settleTimer.current) clearTimeout(settleTimer.current)
    settleTimer.current = setTimeout(settle, 60)
  }, [settle])
  const onMomentumScrollBegin = useCallback(() => {
    if (settleTimer.current) clearTimeout(settleTimer.current)
  }, [])
  useEffect(() => () => { if (settleTimer.current) clearTimeout(settleTimer.current) }, [])

  const onHeaderLayout = useCallback((e: LayoutChangeEvent) => {
    const h = headerSlide(e.nativeEvent.layout.height)
    if (headerHeightChanged(heightRef.current, h)) {
      const hiddenNext = hiddenAfterResize(hiddenNow.current, heightRef.current, h)
      heightRef.current = h
      noteHidden(hiddenNext)
      setHeight(h)
    }
  }, [noteHidden])

  return {
    height,
    away,
    translateY,
    barOpacity,
    reveal,
    onHeaderLayout,
    listProps: {
      onScroll,
      onScrollEndDrag,
      onMomentumScrollBegin,
      onMomentumScrollEnd: settle,
      scrollEventThrottle: 16,
    },
    barHeight: COLLAPSED_BAR_HEIGHT,
  }
}
