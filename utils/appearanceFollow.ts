import type { AppearancePref, ColorScheme } from '../types'

/** Two follow-reloads closer than this would mean the device reports a scheme the app can't start in: stop. */
export const FOLLOW_RELOAD_GUARD_MS = 60_000

type FollowState = {
  pref: AppearancePref
  /** The scheme this run's colours were built with (constants/theme.ts reads it once). */
  loaded: ColorScheme
  /** What the device says now: Appearance.getColorScheme(). */
  device: string | null | undefined
  /** What the device said when this run started. Only a change since then is followed. */
  startDevice: string | null | undefined
  /** The app is in front (iOS reports both schemes while it takes the app-switcher picture). */
  active: boolean
  /** A text field has focus: never throw away what someone is typing. */
  typing: boolean
  now: number
  /** When the last follow-reload happened, or null. */
  lastReloadAt: number | null
}

/**
 * Native, "Match device": the colours are fixed for a run, so when the phone switches
 * light/dark (by hand, or Automatic at sunset) the app restarts itself in the new scheme
 * once it's in front and nobody is typing (Dec 6 2026: it stayed in the old one until killed).
 */
export function shouldFollowDevice(s: FollowState): boolean {
  if (s.pref !== 'system' || !s.active || s.typing) return false
  if (s.device !== 'light' && s.device !== 'dark') return false
  if (s.device === s.loaded) return false
  // Only a switch since launch: a run is never restarted for what the phone said at start-up
  // (Dec 6 2026: the header flow began failing on both CI phones once the launch check existed).
  if (s.device === s.startDevice) return false
  if (s.lastReloadAt != null && s.now - s.lastReloadAt >= 0 && s.now - s.lastReloadAt < FOLLOW_RELOAD_GUARD_MS) return false
  return true
}
