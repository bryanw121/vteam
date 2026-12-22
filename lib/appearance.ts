import { Appearance, AppState, DevSettings, Keyboard } from 'react-native'
import * as Updates from 'expo-updates'
import { colorScheme } from '../constants/theme'
import { resolveColorScheme } from '../constants/colorScheme'
import type { AppearanceApplied, AppearancePref } from '../types'
import { shouldFollowDevice } from '../utils/appearanceFollow'
import { readAppearancePref, readFollowReloadAt, writeAppearancePref, writeFollowReloadAt } from './appearanceStore'
import { flush, track } from './analytics'
import { hasUnsavedForm } from './unsavedForm'

/** Restarts the JS app (the colours are built once per run). Release builds: expo-updates; dev: the dev reload. */
function restartApp(): boolean {
  try {
    if (!__DEV__) { void Updates.reloadAsync(); return true }
    DevSettings.reload()
    return true
  } catch {
    return false
  }
}

/** Saves the choice; when it changes what's on screen, restarts the app in the new scheme (as web reloads the page). */
export function applyAppearance(pref: AppearancePref): AppearanceApplied {
  writeAppearancePref(pref)
  if (pref !== 'system') { try { Appearance.setColorScheme(pref) } catch {} }
  else { try { Appearance.setColorScheme('auto') } catch {} }
  if (resolveColorScheme(pref, Appearance.getColorScheme()) === colorScheme) return 'unchanged'
  // Next tick, after the caller has recorded the change, and once the buffer is sent.
  setTimeout(() => { void flush().catch(() => {}).finally(restartApp) }, 0)
  return 'reloading'
}

/** iOS flips the scheme for a moment while it takes the app-switcher picture, so wait for it to settle. */
const SETTLE_MS = 700

/**
 * "Match device": when the phone switches light/dark while the app is open or in the
 * background, restart in the new scheme once it's in front, nobody is typing (Dec 6 2026)
 * and no form has unsaved work.
 * Returns the cleanup.
 */
export function startAppearanceFollow(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  const startDevice = Appearance.getColorScheme()
  const check = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      const now = Date.now()
      const follow = shouldFollowDevice({
        pref: readAppearancePref(),
        loaded: colorScheme,
        device: Appearance.getColorScheme(),
        startDevice,
        active: AppState.currentState === 'active',
        typing: Keyboard.isVisible() || hasUnsavedForm(),
        now,
        lastReloadAt: readFollowReloadAt(),
      })
      if (!follow) return
      writeFollowReloadAt(now)
      track('appearance_followed', { to: Appearance.getColorScheme() ?? 'unknown' })
      // Send it first: the restart drops the buffer.
      void flush().catch(() => {}).finally(restartApp)
    }, SETTLE_MS)
  }
  const a = Appearance.addChangeListener(check)
  const s = AppState.addEventListener('change', (state) => { if (state === 'active') check() })
  return () => {
    if (timer) clearTimeout(timer)
    a.remove()
    s.remove()
  }
}
