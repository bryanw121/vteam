import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { Platform, ScrollView, ScrollViewProps, StyleProp, View, ViewStyle } from 'react-native'
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, RefreshControlProps } from 'react-native'
import { DocPullToRefresh } from './RefreshControl'
import { useDocScrollMemory, useDocScrollRefocus } from '../hooks/useDocScrollMemory'
import { createRestoreSession, isShown, recallScroll, rememberScroll } from '../utils/scrollMemory'
import type { WebScrollableRef } from '../types'
import type { ScrollViewInstance, ViewInstance } from 'react-native'

type Props = ScrollViewProps & {
  /**
   * When true (mobile web document-scroll mode), no box scrolls here: the
   * content flows in the document and the BODY scrolls — this is what lets
   * Safari/Chrome collapse their URL bars. When false, behave exactly like
   * a ScrollView (native + app-shell web).
   */
  docScroll: boolean
  /**
   * Web only: keep this screen's scroll position under this key and put it back
   * when the screen returns, e.g. 'tab:profile'. See utils/scrollMemory.
   */
  memoryKey?: string
  children?: React.ReactNode
}

/**
 * Web scroll memory (with `memoryKey`). Coming back to a screen on web used to
 * land at the top: the browser's back (and the iPhone swipe-back, which is the
 * same thing) remounts the tab screens, a screen under a pushed route or an
 * inactive tab is hidden with display:none (which zeroes scrollTop), and
 * leaving document-scroll mode scrolls the window to 0. The offset is kept in
 * a module-level map while the view is shown and restored when the view mounts
 * or is shown again. Document mode is `useDocScrollMemory`; ScrollView mode is
 * below. Native keeps offsets on its own, so none of this runs there.
 */
export function DocScrollView({ docScroll, memoryKey, children, style, contentContainerStyle, onScroll, onLayout, ...rest }: Props) {
  const remember = Platform.OS === 'web' && !!memoryKey
  const scrollRef = useRef<ScrollViewInstance>(null)
  const docRef = useRef<ViewInstance>(null)
  const wasShown = useRef(false)
  const restoreSession = useRef(createRestoreSession(remember && !!memoryKey && recallScroll(memoryKey) > 0))
  const docLayout = useDocScrollMemory(memoryKey, docScroll, docRef, onLayout)
  // A tab screen stays mounted under a pushed screen (Profile under Cheers): hide it as it
  // leaves and put the offset back before showing it on Back, so it never paints at the top
  // and then jumps (the flicker).
  useDocScrollRefocus(memoryKey ?? '', remember && docScroll, docRef, docRef)

  useEffect(() => () => { restoreSession.current.cancel(true) }, [])

  const scrollNode = () => (scrollRef.current as unknown as WebScrollableRef)?.getScrollableNode?.() ?? null

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (remember && memoryKey && !restoreSession.current.isRestoring() && isShown(scrollNode())) {
      rememberScroll(memoryKey, e.nativeEvent.contentOffset.y)
    }
    onScroll?.(e)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs are stable
  }, [remember, memoryKey, onScroll])

  // Coming back with a remembered offset: hide the content until it's restored, so it never
  // paints at the top and then jumps (the flicker on Back). A timer always shows it again.
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reveal = () => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null }
    const el = scrollNode()
    if (el?.style) el.style.visibility = ''
  }
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || docScroll || !remember || !memoryKey || recallScroll(memoryKey) <= 0) return
    const el = scrollNode()
    if (!el?.style) return
    el.style.visibility = 'hidden'
    hideTimer.current = setTimeout(reveal, 400)
    return reveal
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per mount
  }, [])

  // Restore when the ScrollView first gets a size (mount, including the remount
  // after a browser back) and whenever it is shown again after being hidden.
  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    onLayout?.(e)
    if (!remember || !memoryKey) return
    const shown = e.nativeEvent.layout.height > 0
    const cameBack = shown && !wasShown.current
    wasShown.current = shown
    if (!shown) {
      restoreSession.current.cancel(false)
      restoreSession.current.setPending(true)
      return
    }
    if (!cameBack) return
    const y = recallScroll(memoryKey)
    if (y <= 0) {
      restoreSession.current.cancel(true)
      reveal()
      return
    }
    restoreSession.current.start({
      y,
      ready: () => isShown(scrollNode()),
      apply: to => scrollRef.current?.scrollTo({ y: to, animated: false }),
      current: () => scrollNode()?.scrollTop ?? y,
      onDone: reveal,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs are stable
  }, [remember, memoryKey, onLayout])

  if (Platform.OS !== 'web') {
    return (
      <ScrollView ref={scrollRef} style={style} contentContainerStyle={contentContainerStyle} {...rest} onScroll={onScroll} onLayout={onLayout}>
        {children}
      </ScrollView>
    )
  }

  // Web: the same boxes in both modes, so what is typed inside stays when a phone turns past the
  // sidebar breakpoint (Dec 21 2026: a ScrollView here and a View there rebuilt the profile and
  // club editors). The boxes the mode doesn't use are `display: contents`: no part in the layout.
  const pull = docScroll && React.isValidElement<RefreshControlProps>(rest.refreshControl) ? rest.refreshControl.props : null
  return (
    <ScrollView
      ref={scrollRef}
      {...rest}
      style={docScroll ? NO_BOX : style}
      contentContainerStyle={docScroll ? NO_BOX : contentContainerStyle}
      refreshControl={docScroll && rest.refreshControl ? React.cloneElement(rest.refreshControl, { enabled: false, refreshing: false }) : rest.refreshControl}
      onScroll={remember && !docScroll ? handleScroll : onScroll}
      onLayout={docScroll ? undefined : remember ? handleLayout : onLayout}
      scrollEventThrottle={remember ? rest.scrollEventThrottle ?? 16 : rest.scrollEventThrottle}
    >
      <View
        ref={docRef}
        onLayout={!docScroll ? undefined : remember ? docLayout : onLayout}
        style={docScroll ? [style as StyleProp<ViewStyle>, contentContainerStyle as StyleProp<ViewStyle>, { flex: undefined } as ViewStyle] : NO_BOX}
      >
        {/* The body scrolls here, so pull-to-refresh listens on the document instead (#35). */}
        {pull && <DocPullToRefresh {...pull} />}
        {children}
      </View>
    </ScrollView>
  )
}

const NO_BOX: ViewStyle = { display: 'contents', overflow: 'visible' }
