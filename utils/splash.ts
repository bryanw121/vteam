/**
 * How long the loading screen stays at least: one full bounce of the ball (drop,
 * squash, back up: the 1.1 s cycle in splashCss.ts / AppSplashContent.tsx) and the
 * wordmark landing, so a fast start doesn't flash the splash on and off before
 * anyone can see what it was. Loading runs underneath the whole time, so a slow
 * start isn't made any slower.
 */
export const SPLASH_MIN_MS = 1150
/** The splash fades out over this long once it may go. */
export const SPLASH_FADE_MS = 250

/** ms still to wait before fading out, given how long the splash has been up. No wait with reduced motion: nothing moves. */
export function splashHoldMs(elapsedMs: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0
  return Math.max(0, Math.round(SPLASH_MIN_MS - elapsedMs))
}

/**
 * A launch that opens on the Events feed keeps the splash until the feed has its
 * first rows, so the games are there when it fades (Dec 4 2026). Capped, so a
 * stalled server shows the feed's own "isn't answering" state instead of a splash
 * that never leaves (#289).
 */
export const SPLASH_FEED_WAIT_MAX_MS = 3500

/** Whether the splash may start fading now (the one-bounce hold, `splashHoldMs`, still applies after this). */
export function splashMayEnd(o: { appReady: boolean; waitsForFeed: boolean; feedReady: boolean; elapsedMs: number }): boolean {
  if (!o.appReady) return false
  if (!o.waitsForFeed || o.feedReady) return true
  return o.elapsedMs >= SPLASH_FEED_WAIT_MAX_MS
}

/** Launch paths that open on the Events feed (the tab's own address, with or without a query). */
export function landsOnFeed(pathname: string | null | undefined): boolean {
  return pathname === '/' || pathname === '' || pathname === '/index'
}
