import { useSyncExternalStore } from 'react'

/**
 * How tall the box pinned to the bottom of the screen is (a comment or message composer), so
 * `ServerStatusBar` floats above it instead of over what is being typed (#556). 0 = none.
 */
let lift = 0
const listeners = new Set<() => void>()

export function setStatusBarLift(px: number): void {
  if (px === lift) return
  lift = px
  listeners.forEach(l => l())
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useStatusBarLift = () => useSyncExternalStore(subscribe, () => lift, () => 0)
