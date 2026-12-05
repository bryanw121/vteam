import { useSyncExternalStore } from 'react'

/**
 * "When the loading animation ends, the games are already there" (Bryan, Dec 4 2026).
 *
 * The splash (app/_layout.tsx) stays up on a launch that opens on the Events feed
 * until the feed has its first rows (saved snapshot, the page's own prefetch or the
 * app's fetch), or the read failed and the feed can say so. `markFeedReady` is
 * called from hooks/feed (trackFirstPaint and the span fetch); the rule for when the
 * splash may go is pure in utils/splash.ts (`splashMayEnd`). Once per launch.
 */
let ready = false
const listeners = new Set<() => void>()

export function markFeedReady(): void {
  if (ready) return
  ready = true
  listeners.forEach(l => l())
}

export function isFeedReady(): boolean {
  return ready
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useFeedReady(): boolean {
  return useSyncExternalStore(subscribe, isFeedReady, isFeedReady)
}

/** Test-only. */
export function __resetFeedReady(): void {
  ready = false
}
