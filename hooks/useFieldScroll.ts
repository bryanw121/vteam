import { useCallback, useMemo, useRef } from 'react'
import { AccessibilityInfo, type ScrollViewInstance, type ViewInstance } from 'react-native'
import type { FieldScroll } from '../types'

/** Room left above the field, so its label isn't against the header. */
const ABOVE = 24
/** After the errors (and a section that opened for one) have been drawn. */
const DRAWN_MS = 60

/**
 * Takes a form to the field that stops it from saving: `scrollRef` on the ScrollView, `field(name)`
 * as the ref of a View around each checked field, `show(name, message)` to go there. The position is
 * measured on the jump, so errors and opened sections above it don't throw it off.
 */
export function useFieldScroll<F extends string>(): FieldScroll<F> {
  const scrollRef = useRef<ScrollViewInstance | null>(null)
  const nodes = useRef(new Map<F, ViewInstance>())
  const setters = useRef(new Map<F, (node: ViewInstance | null) => void>())

  const field = useCallback((name: F) => {
    let set = setters.current.get(name)
    if (!set) {
      set = node => { if (node) nodes.current.set(name, node); else nodes.current.delete(name) }
      setters.current.set(name, set)
    }
    return set
  }, [])

  const show = useCallback((name: F, message: string) => {
    AccessibilityInfo.announceForAccessibility?.(message)
    setTimeout(() => {
      const scroll = scrollRef.current
      const content = scroll?.getInnerViewRef?.()
      if (!scroll || !content) return
      nodes.current.get(name)?.measureLayout(content, (_x, y) => scroll.scrollTo({ y: Math.max(0, y - ABOVE), animated: true }), () => {})
    }, DRAWN_MS)
  }, [])

  return useMemo(() => ({ scrollRef, field, show }), [field, show])
}
