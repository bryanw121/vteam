import type { WebPushState } from '../types'

/** seen_banners id for the first-open notifications sheet: shown once per account. */
export const PUSH_ASK_ID = 'push-ask-v1'

export type PushAskKind = 'ask' | 'get-app'

/**
 * Which first-open notifications sheet to show, if any (Dec 6 2026: live had no push
 * tokens at all, because vteam only asked from a line on a game page).
 * - `ask`: push can be turned on here (browser or phone app).
 * - `get-app`: iPhone Safari, which can't get push in a tab: offer the app, once it is listed.
 */
export function pushAskKind(state: WebPushState, opts: { seen: boolean; appStoreUrl: string | null; path: string; tourActive: boolean }): PushAskKind | null {
  if (opts.seen || opts.tourActive) return null
  // Not over setup or sign-in screens: those come first, and the sheet waits for the next screen.
  if (/^\/(welcome|login|register|reset-password)\b/.test(opts.path)) return null
  if (state === 'ask') return 'ask'
  if (state === 'needs-install' && opts.appStoreUrl) return 'get-app'
  return null
}
