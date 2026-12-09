/**
 * Swipe a chat left to see every message's time (Dec 8 2026, like iMessage): your own bubbles and
 * a column of times slide in from the right while the finger holds, and spring back on release.
 * Pure rules here; the gesture is hooks/chat/useChatSwipe.ts.
 */

/** How far the times slide in, in points. */
export const SWIPE_REVEAL = 64

/** A move is the time swipe only when it goes left and is clearly sideways, so scrolling is untouched. */
export function claimsTimeSwipe(dx: number, dy: number): boolean {
  return dx < -10 && Math.abs(dx) > Math.abs(dy) * 2
}

/** The finger's sideways travel, held between fully hidden and fully shown. */
export function revealOffset(dx: number): number {
  return Math.max(-SWIPE_REVEAL, Math.min(0, dx))
}
