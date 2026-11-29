/**
 * Helpers for DocScrollView's web scroll memory (see components/DocScrollView).
 * No React Native imports, so they unit-test without a renderer.
 */

/**
 * Last scroll offset per screen (`memoryKey`), for this page load. Module-level
 * so it outlives a remount: the browser's back remounts the tab screens.
 */
const offsets = new Map<string, number>()

export function rememberScroll(key: string, y: number): void {
  offsets.set(key, Math.max(0, y))
}

/** The remembered offset, or 0. */
export function recallScroll(key: string): number {
  return offsets.get(key) ?? 0
}

/** Forget every remembered offset (on sign-out, and between tests). */
export function clearScrollMemory(): void {
  offsets.clear()
}

/** Whether a DOM node is displayed (a display:none ancestor gives it no box). */
export function isShown(node: { offsetHeight: number } | null | undefined): boolean {
  return !!node && node.offsetHeight > 0
}

type Restore = {
  /** The offset to go back to. */
  y: number
  /** True once the scroll target can take the offset (e.g. doc-scroll is back on). */
  ready: () => boolean
  apply: (y: number) => void
  /** The target's current offset, to tell whether `apply` took. */
  current: () => number
  /** Frames to keep trying while content is still laying out (default 30, about half a second). */
  frames?: number
  nextFrame?: (cb: () => void) => void
  /** Called once when the offset took or the frames ran out. */
  onDone?: () => void
}

/**
 * Puts a scroll offset back once the target is ready, retrying for a few frames
 * because a just-shown screen (or the document, when doc-scroll turns back on)
 * may not be tall enough yet and the browser clamps the offset.
 *
 * Returns a `cancel` function that stops any pending retry and prevents `onDone`
 * from firing after cancellation.
 */
export function restoreWhenReady({ y, ready, apply, current, frames = 30, nextFrame, onDone }: Restore): () => void {
  let cancelled = false
  let rafId: number | null = null
  const schedule = nextFrame ?? ((cb: () => void) => {
    rafId = requestAnimationFrame(() => {
      rafId = null
      cb()
    })
  })
  let left = frames
  const attempt = () => {
    if (cancelled) return
    if (ready()) {
      apply(y)
      if (current() >= y - 1) { onDone?.(); return }
    }
    if (--left > 0) schedule(attempt)
    else onDone?.()
  }
  // Try now first: a frame painted at the wrong offset before the jump is the flicker this avoids.
  attempt()
  return () => {
    cancelled = true
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId)
      rafId = null
    }
  }
}

export type RestoreSession = {
  /** True while a restore pass is in flight (or waiting to start). */
  isRestoring: () => boolean
  /** Mark whether a restore is pending/active (e.g. while hidden before layout). */
  setPending: (pending: boolean) => void
  /** Cancel any in-flight restore pass. */
  cancel: (clearRestoring?: boolean) => void
  /** Cancel any previous pass and run a single restore pass with its own token. */
  start: (opts: Restore) => void
}

/**
 * Serializes scroll restores for one scrollable view (#413): starting a new
 * pass cancels the previous one, and `isRestoring()` stays true until the
 * latest pass finishes so clamped intermediate `scrollTo` events never
 * overwrite the remembered offset.
 */
export function createRestoreSession(initialPending = false): RestoreSession {
  let seq = 0
  let activeToken: number | null = null
  let pending = initialPending
  let cancelCurrent: (() => void) | null = null

  const cancel = (clearRestoring = false) => {
    cancelCurrent?.()
    cancelCurrent = null
    activeToken = null
    if (clearRestoring) pending = false
  }

  return {
    isRestoring: () => pending || activeToken !== null,
    setPending: (next: boolean) => {
      pending = next
      if (!next && activeToken === null) {
        cancelCurrent?.()
        cancelCurrent = null
      }
    },
    cancel,
    start: (opts: Restore) => {
      cancelCurrent?.()
      cancelCurrent = null
      const token = ++seq
      activeToken = token
      pending = false
      const stop = restoreWhenReady({
        ...opts,
        onDone: () => {
          if (activeToken !== token) return
          activeToken = null
          cancelCurrent = null
          opts.onDone?.()
        },
      })
      if (activeToken === token) cancelCurrent = stop
    },
  }
}

/**
 * Memory key for one event tab: the browser's Back remounts the event screen, and
 * without a key it came back at the top (#376). Each tab keeps its own offset.
 */
export function eventScrollKey(eventId: string, tab: 'details' | 'people'): string {
  return `event:${eventId}:${tab}`
}
