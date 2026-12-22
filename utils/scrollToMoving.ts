/** How long a scroll keeps following its target. */
const FOLLOW_MS = 2000
const PLAYER_MOVES = ['wheel', 'touchstart', 'mousedown', 'keydown'] as const

/**
 * Web: scrolls to `el` and follows it while things above it still grow, until the player scrolls
 * themselves (Dec 21 2026). An icon has no width before its font is in, so on a first visit card lines
 * wrapped a moment later, every card grew, and a `?day=` link or a day picked at once stopped up to
 * 590 px short. `offset` is the scroller's own offset, `go` starts its smooth scroll to one.
 */
export function scrollToMoving(el: HTMLElement, offset: () => number, go: (top: number) => void): void {
  const until = Date.now() + FOLLOW_MS
  let aimed = NaN
  let stopped = false
  const stop = () => { stopped = true; PLAYER_MOVES.forEach(e => window.removeEventListener(e, stop, true)) }
  PLAYER_MOVES.forEach(e => window.addEventListener(e, stop, { capture: true, passive: true }))
  const follow = () => {
    if (stopped) return
    if (!el.isConnected || Date.now() > until) { stop(); return }
    const top = el.getBoundingClientRect().top + offset()
    if (!(Math.abs(top - aimed) <= 1)) { aimed = top; go(top) }
    requestAnimationFrame(follow)
  }
  follow()
}

/** Web: the box around `el` that scrolls. */
export function scrollerOf(el: HTMLElement): HTMLElement | null {
  let box = el.parentElement
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
  return box
}
