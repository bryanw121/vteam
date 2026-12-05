/**
 * The Events header on phones collapses as the feed scrolls (Dec 5 2026, like Instagram's feed and
 * Apple's large titles): scrolling down slides the whole header (title, search, pills, day strip)
 * up with the finger, scrolling up brings it back from anywhere, and a slim bar with a small
 * "Events." fades in while it is away. A release half way finishes the move. Pure, so the hook
 * (`hooks/feed/useCollapsingHeader.ts`) and its tests share one set of rules.
 *
 * `hidden` is how many points of the header are scrolled away: 0 is fully shown, `height` fully hidden.
 */

/** The slim bar left at the top while the header is away. */
export const COLLAPSED_BAR_HEIGHT = 44

/** How long a finishing slide or a reveal takes (ms). */
export const HEADER_SLIDE_MS = 220

/** The header moves with the scroll: down hides, up shows, never past fully shown or fully hidden. */
export function nextHidden(hidden: number, dy: number, height: number): number {
  if (height <= 0) return 0
  return Math.min(height, Math.max(0, hidden + dy))
}

/**
 * Where a header left part way should settle when the scroll stops, or null to leave it.
 * Near the top of the feed it always comes back: hiding it there would leave a blank band.
 */
export function snapTarget(hidden: number, height: number, scrollY: number): number | null {
  if (height <= 0 || hidden <= 0 || hidden >= height) return null
  if (scrollY < height) return 0
  return hidden > height / 2 ? height : 0
}

/** The scroll offset the header reacts to: a pull past the top (iOS bounce) counts as the top. */
export function feedScrollY(y: number): number {
  return Math.max(0, y)
}

/** The opacity of the slim bar for a header `hidden` points away: it fades in over the last 40 points. */
export function collapsedBarOpacity(hidden: number, height: number): number {
  const start = Math.max(0, height - 40)
  if (height <= 0 || hidden <= start) return 0
  return Math.min(1, (hidden - start) / (height - start))
}
