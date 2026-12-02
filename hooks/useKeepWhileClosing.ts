import { useRef } from 'react'

/**
 * What a sheet or dialog shows while it closes: the live value while open, the last open one
 * after. Screens clear what a sheet shows (the session, the item) in the same render that hides
 * it; drawn live, the content vanished before the slide-out and the close flickered (Dec 1 2026).
 * `BottomSheet` and `ConfirmDialog` use it, so every sheet gets it.
 */
export function useKeepWhileClosing<T>(visible: boolean, value: T): T {
  const last = useRef(value)
  if (visible) last.current = value
  return visible ? value : last.current
}
