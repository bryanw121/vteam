import { theme } from '../constants/theme'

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

/**
 * How far the header slides to be gone: its drawn height, rounded up. Rounded to the nearest point,
 * a header of 211.4 slid 211 and left a sliver of the day strip under the slim bar, which Android
 * still reported as on screen (the Android flow 05-collapsing-header, red from Dec 9 2026).
 */
export function headerSlide(layoutHeight: number): number {
  return Math.ceil(layoutHeight)
}

/** Whether a new height restarts the slide. Any growth counts (less would leave a sliver); a point less doesn't. */
export function headerHeightChanged(current: number, next: number): boolean {
  return next > 0 && (next > current || current - next > 1)
}

/**
 * How much stays hidden when the header changes height mid-feed (the update banner arriving, a notice
 * dismissed): a header that was away stays away, one that was showing stays as it was.
 */
export function hiddenAfterResize(hidden: number, height: number, next: number): number {
  return headerAway(hidden, height) ? next : Math.min(hidden, next)
}

/** What to take off the scroll (and the slides so far) so a new native clamp starts at `hidden`. */
export function clampOrigin(scrollY: number, nudge: number, hidden: number): number {
  return scrollY + nudge - hidden
}

/** The header moves with the scroll: down hides, up shows, never past fully shown or fully hidden. */
export function nextHidden(hidden: number, dy: number, height: number): number {
  if (height <= 0) return 0
  return Math.min(height, Math.max(0, hidden + dy))
}

/**
 * Where a header left part way should settle when the scroll stops, or null to leave it. It
 * finishes the move the finger was making (`direction`: the sign of the last scroll step, up < 0),
 * as Instagram and Safari do: a short scroll up always brings it back, however tall the header
 * (Dec 5 2026: with the first-visit banner the header was so tall that a flick up showed less than
 * half and the old nearest-end rule hid it again). With no direction, the nearer end wins.
 * Near the top of the feed it always comes back: hiding it there would leave a blank band.
 */
export function snapTarget(hidden: number, height: number, scrollY: number, direction = 0): number | null {
  if (height <= 0 || hidden <= 0 || hidden >= height) return null
  if (scrollY < height) return 0
  if (direction < 0) return 0
  if (direction > 0) return height
  return hidden > height / 2 ? height : 0
}

/**
 * Whether the header is fully away. Then it is hidden from screen readers too: clipped off screen it
 * still has a frame inside the iPhone's status-bar band, so VoiceOver (and the iPhone flow) found the
 * day strip there (Dec 5 2026).
 */
export function headerAway(hidden: number, height: number): boolean {
  return height > 0 && hidden >= height
}

/** The direction of a scroll step: -1 up (header comes back), 1 down, or the previous one when still. */
export function scrollDirection(previous: number, dy: number): number {
  if (dy < 0) return -1
  if (dy > 0) return 1
  return previous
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

/**
 * The header's Android elevation: above every feed card's. On Android a card's shadow elevation
 * draws it over a sibling with less, whatever its zIndex, so with none the cards slid over the
 * header when it came back mid-feed.
 */
/** The shadows feed cards use (`theme.shadow`), whose Android elevation the header must clear. */
export const FEED_CARD_ELEVATIONS = [theme.shadow.sm.elevation, theme.shadow.md.elevation, theme.shadow.card.elevation]

export function headerElevation(cardElevations: number[]): number {
  return Math.max(0, ...cardElevations) + 1
}
