import { startTransition, useEffect, useState } from 'react'
import { Platform } from 'react-native'
import { recallScroll } from '../../utils/scrollMemory'

/**
 * Whether the web's Events feed draws every card yet (utils/firstCards). False until the first ones
 * have been painted, then true for good. True from the start on the phones (their list already draws a
 * few at a time), when a scroll offset is about to be put back, and as soon as `now` says the player is
 * going somewhere further down (a picked or linked day): those need the whole feed's height.
 */
export function useDrawRest({ ready, now, memoryKey }: { ready: boolean; now: boolean; memoryKey: string }): boolean {
  const [drawn, setDrawn] = useState(() => Platform.OS !== 'web' || recallScroll(memoryKey) > 0)
  useEffect(() => {
    if (drawn) return
    if (now) { setDrawn(true); return }
    if (!ready) return
    let timer: ReturnType<typeof setTimeout> | undefined
    // The frame that shows the first cards, then the rest: a transition, so a tap isn't kept waiting.
    const frame = requestAnimationFrame(() => { timer = setTimeout(() => startTransition(() => setDrawn(true)), 0) })
    return () => { cancelAnimationFrame(frame); clearTimeout(timer) }
  }, [drawn, now, ready])
  return drawn || now
}
