import { AppState, Keyboard, type AppStateStatus } from 'react-native'
import { currentScreen, flush, track } from './analytics'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import { hasUnsavedForm } from './unsavedForm'
import { reloadAllowed, shouldReloadOnResume, type ChunkErrorAction, type UpdateReloadHow } from '../utils/staleBuild'

/**
 * Native: the app's JavaScript is bundled, so a deploy can't take a screen's
 * code away (#359); the web version is lib/staleBuild.web.ts.
 *
 * What native does have is the over-the-air update lag (Dec 5 2026): expo-updates
 * downloads a new update in the background on launch and only runs it on the
 * next launch, so the first open after every update showed the previous code
 * (TestFlight build 8 kept drawing the Events title in the system font until
 * the app was closed and opened again). `startStaleBuildWatch` (root layout)
 * moves the app onto a downloaded or newly published update the way the web
 * moves a tab onto a new build: when the app comes back after 10+ minutes in
 * the background, unless the keyboard is up (someone is
 * typing) or a form has unsaved work (`lib/unsavedForm`). Opening is never slowed down.
 */

type UpdatesModule = typeof import('expo-updates')

function updates(): UpdatesModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-updates') as UpdatesModule
    return mod.isEnabled ? mod : null
  } catch {
    return null
  }
}

function isTyping(): boolean {
  try {
    // The keyboard is up only while a text field has focus.
    return Keyboard.isVisible()
  } catch {
    return false
  }
}

/** In memory only: a reload starts a fresh JS runtime, which is on the new update. */
let lastReloadAt: number | null = null

/** True when an update newer than the running one is downloaded and ready to run. */
async function updateReady(mod: UpdatesModule): Promise<boolean> {
  const check = await mod.checkForUpdateAsync()
  if (!check.isAvailable) return false
  const fetched = await mod.fetchUpdateAsync()
  return fetched.isNew
}

async function reloadInto(mod: UpdatesModule, how: UpdateReloadHow): Promise<void> {
  lastReloadAt = Date.now()
  track(ANALYTICS_EVENTS.appUpdatedInTab, { how, screen: currentScreen() ?? 'unknown' })
  await Promise.race([flush(), new Promise(r => setTimeout(r, 800))])
  await mod.reloadAsync()
}

/** Watch for the app coming back to the foreground; returns a stop function. Safe to call more than once. */
let stopWatch: (() => void) | null = null
export function startStaleBuildWatch(): () => void {
  if (stopWatch) return stopWatch
  const mod = updates()
  if (!mod) return () => {}
  // Only a real trip to the background counts: not the state the app starts in (Android can
  // report it as unknown before the first change), and not 'inactive' (iOS Control Center,
  // a system dialog). The latest trip is the one measured.
  let awayAt: number | null = null
  let checking = false
  const onChange = (state: AppStateStatus) => {
    if (state === 'background') {
      awayAt = Date.now()
      return
    }
    if (state !== 'active') return
    const awayMs = awayAt === null ? 0 : Date.now() - awayAt
    awayAt = null
    if (checking || awayMs <= 0) return
    if (!shouldReloadOnResume({ hiddenMs: awayMs, relation: 'newer', typing: false, allowed: true })) return
    checking = true
    void updateReady(mod)
      .then(ready => {
        const reload = shouldReloadOnResume({
          hiddenMs: awayMs,
          relation: ready ? 'newer' : 'same',
          typing: isTyping() || hasUnsavedForm(),
          allowed: reloadAllowed(lastReloadAt, Date.now()),
        })
        if (reload) return reloadInto(mod, 'resume')
      })
      .catch(() => { /* offline or the update server is down: try again next time */ })
      .finally(() => { checking = false })
  }
  const sub = AppState.addEventListener('change', onChange)
  stopWatch = () => {
    sub.remove()
    stopWatch = null
  }
  return stopWatch
}

export async function handleChunkError(): Promise<ChunkErrorAction> {
  return 'crash'
}

export function takeUpdateNotice(): UpdateReloadHow | null {
  return null
}
