/**
 * Pure rules of the navigation shell (#426): the phone tab bar and the desktop sidebar
 * (`app/(app)/(tabs)/_layout.tsx`, `app/(app)/_layout.tsx`). Unit-tested in
 * `__tests__/navShell.test.ts`.
 */

/** What an unread count shows: nothing at 0, the number, or "99+". */
export function badgeLabel(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) return null
  return count > 99 ? '99+' : String(Math.floor(count))
}

/** Within this much of the top, the phone tab bar always shows. */
export const TAB_BAR_REVEAL_TOP = 60
/** Scroll moves smaller than this leave the bar as it is (jitter, rubber-banding). */
export const TAB_BAR_SCROLL_SLOP = 5

/**
 * Whether the phone tab bar should be hidden after the page scrolled from `prevY` to `y`:
 * shown near the top, hidden while scrolling down, shown again scrolling up, unchanged
 * (`null`) for tiny moves.
 */
export function nextTabBarHidden(y: number, prevY: number): boolean | null {
  if (y <= TAB_BAR_REVEAL_TOP) return false
  const diff = y - prevY
  if (Math.abs(diff) <= TAB_BAR_SCROLL_SLOP) return null
  return diff > 0
}

/**
 * The window scroll listener's say over the bar (#791): nothing while a screen holds it hidden
 * (Edit profile: a bounce at the top or a field taking focus scrolls the window, and the bar
 * came back over the form), otherwise `nextTabBarHidden`.
 */
export function tabBarAfterScroll(y: number, prevY: number, held: boolean): boolean | null {
  return held ? null : nextTabBarHidden(y, prevY)
}

/**
 * Stack screens a tab press leaves by resetting to the tab's own route (settings, another
 * player's profile, a conversation): the pager alone would switch tabs underneath them.
 */
export function tabPressResetsStack(pathname: string): boolean {
  return pathname.startsWith('/settings') || /^\/profile\/[^/]+$/.test(pathname) || pathname.startsWith('/chat')
}

/**
 * The Host sheet's choices for a city (#658): Book a court only where it has the city's court
 * calendars (`courts` in FEED_REGIONS), so a Dallas host isn't sent to Austin's courts.
 */
export function createMenuFor<T extends { needsCourts?: boolean }>(options: readonly T[], cityHasCourts: boolean): T[] {
  return options.filter(o => !o.needsCourts || cityHasCourts)
}
