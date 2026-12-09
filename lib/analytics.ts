import { colorScheme } from '../constants/theme'
import { AppState, Platform } from 'react-native'
import { supabase } from './supabase'
import { isServerDown, lastWakeAt, onServerRecovered } from './serverHealth'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import { currentAppVersion } from '../utils/appVersion'
import { browserAgent, isBotAgent } from '../utils/botAgent'
import type { AnalyticsEventName, AnalyticsProps } from '../types'

/**
 * Lightweight usage metrics. `track(name, props)` buffers an event; the buffer
 * goes to `app_events` in one insert every FLUSH_MS, when the app goes to the
 * background, or when the web page is hidden. Best effort by design: it never
 * throws, drops a batch the server rejects instead of retrying, and switches
 * itself off if the table doesn't exist yet.
 *
 * Off under Jest, and in automated browsers (navigator.webdriver) so e2e runs
 * don't write rows, unless a test opts in with localStorage
 * `vteam.analytics = 'on'` (the metrics e2e does, and intercepts the insert).
 *
 * Sessions and online now (usage metrics design, Nov 2026): `startUsageTracking()` (root
 * layout, once) opens a session (a random id kept in memory) and, while the app is open and
 * visible, calls `app_heartbeat` once a minute with the session, device, platform, app version
 * and the screen type now on (`noteScreen`). A new session starts on launch, after 30 minutes
 * hidden or in the background, and when the signed-in account changes (`setUsageUser`). Every
 * event carries its session id and the app version. There is no per-player opt-out (creating an
 * account accepts it; the Privacy Policy says so); it stays off under Jest and in automated
 * browsers like the events.
 */

export const ANALYTICS_FLUSH_MS = 10_000
/** Oldest events are dropped beyond this (e.g. offline for a long time). */
const MAX_BUFFER = 200
/** Rows per insert. */
const MAX_BATCH = 50
const MAX_PROPS_CHARS = 900
const ANON_ID_KEY = 'vteam.anonId'
const OPT_IN_KEY = 'vteam.analytics'
/** Back after longer than this hidden / in the background = a new session. */
export const SESSION_IDLE_MS = 30 * 60_000
export const HEARTBEAT_MS = 60_000

type PendingEvent = { name: AnalyticsEventName; props: AnalyticsProps; session: string | null }

let buffer: PendingEvent[] = []
let timer: ReturnType<typeof setTimeout> | null = null
let flushing: Promise<void> | null = null
let listening = false
let disabled: boolean | null = null
let anonId: string | null = null
let anonIdLoading: Promise<string> | null = null

/** The open session; null before startUsageTracking() or after opting out. */
let session: { id: string; userId: string | null } | null = null
let sessionUser: string | null = null
let hiddenAt: number | null = null
let visible = false
let started = false
let heartbeatTimer: ReturnType<typeof setInterval> | null = null
let heartbeatMissing = false
let screen: string | null = null
/** The session the current screen's screen_view went out under (a new session sends it again). */
let screenSessionId: string | null = null
/** The first screen noted this launch: where the visit landed. */
let firstScreen: string | null = null
/**
 * The id the first session will take. Events tracked before startUsageTracking() opens it
 * (the first screen, the first feed paint, a banner: the app hydrates first) carry it, so they
 * land in that session instead of none (#326: 17% of screen views had no session).
 */
let pendingSessionId: string | null = null

/** The open session's id, or the one the first session will take. */
function currentSessionId(): string {
  if (session) return session.id
  pendingSessionId ??= randomId()
  return pendingSessionId
}

/**
 * When this launch started counting, for first-paint timings. Web: the page's time origin,
 * moved to the moment it was first shown if it opened in a background tab. Native: when this
 * module loaded (the root layout imports it first thing). `performance.now()` on iOS counts
 * from much earlier (#326: feed_first_paint read 22–26 hours there).
 */
const moduleLoadedAt = Date.now()
/**
 * Native (#625): the first moment the app was in front. A launch iOS starts in the background
 * (a push, a prefetch) counted minutes before anyone saw it, so its feed_first_paint read 132 s
 * and 2,741 s; it now counts from when the app first became active.
 */
let nativeShownAt: number | null = null
try {
  if (Platform.OS !== 'web') {
    if (AppState.currentState === 'active') nativeShownAt = moduleLoadedAt
    else {
      const sub = AppState.addEventListener('change', s => {
        if (s !== 'active' || nativeShownAt !== null) return
        nativeShownAt = Date.now()
        sub.remove()
      })
    }
  }
} catch { /* tests without AppState */ }
let webShownAt: number | null = null
try {
  if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof performance !== 'undefined') {
    if (document.visibilityState !== 'hidden') webShownAt = 0
    else {
      const onVisible = () => {
        if (document.visibilityState === 'hidden') return
        webShownAt = performance.now()
        document.removeEventListener('visibilitychange', onVisible)
      }
      document.addEventListener('visibilitychange', onVisible)
    }
  }
} catch { /* no document: native or tests */ }

/** Milliseconds since this launch was first on screen (see above); null if a web page was never shown. */
export function msSinceOpen(now: number = Date.now()): number | null {
  if (Platform.OS === 'web' && typeof performance !== 'undefined') {
    return webShownAt === null ? null : Math.round(performance.now() - webShownAt)
  }
  return Math.max(0, now - (nativeShownAt ?? moduleLoadedAt))
}

/** The web path this page loaded on (the Events feed is `/`). */
let loadPath: string | null = null
try {
  if (Platform.OS === 'web' && typeof window !== 'undefined') loadPath = window.location.pathname
} catch { /* no window */ }

/**
 * Did this launch open on the Events feed? Web: the path the page loaded on. Native: the first
 * screen noted (the app opens on Events unless a link or push sent it elsewhere).
 */
export function landedOnFeed(): boolean {
  if (Platform.OS === 'web') return loadPath === '/' || loadPath === null
  return firstScreen === null || firstScreen === '/'
}

/** Did this web page load on an event page (`/event/<id>`, a shared link)? False on native. */
export function landedOnEventPage(): boolean {
  return Platform.OS === 'web' && loadPath !== null && loadPath.startsWith('/event/')
}

function webStorage(): Storage | null {
  if (Platform.OS !== 'web') return null
  try { return typeof window !== 'undefined' ? window.localStorage : null } catch { return null }
}

/** Whether analytics is off (Jest, automated browsers without the opt-in). */
export function isDisabled(): boolean {
  if (disabled !== null) return disabled
  let off = false
  try { off = typeof process !== 'undefined' && !!process.env?.JEST_WORKER_ID } catch { /* no process */ }
  try {
    if (!off && typeof navigator !== 'undefined' && (navigator as { webdriver?: boolean }).webdriver) {
      off = webStorage()?.getItem(OPT_IN_KEY) !== 'on'
    }
  } catch { /* no navigator */ }
  disabled = off
  return off
}

function randomId(): string {
  try {
    const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
    if (c?.randomUUID) return c.randomUUID()
  } catch { /* fall through */ }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`
}

/** The random per-device id (created on first use, kept in local storage). */
export function loadAnonId(): Promise<string> {
  if (anonId) return Promise.resolve(anonId)
  if (!anonIdLoading) {
    anonIdLoading = (async () => {
      const store = webStorage()
      try {
        if (store) {
          anonId = store.getItem(ANON_ID_KEY) || randomId()
          store.setItem(ANON_ID_KEY, anonId)
        } else if (Platform.OS !== 'web') {
          const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default
          anonId = (await AsyncStorage.getItem(ANON_ID_KEY)) || randomId()
          void AsyncStorage.setItem(ANON_ID_KEY, anonId).catch(() => {})
        }
      } catch { /* storage unavailable: per-session id */ }
      anonId ??= randomId()
      return anonId
    })()
  }
  return anonIdLoading
}

function listen(): void {
  if (listening) return
  listening = true
  try {
    AppState.addEventListener('change', state => { if (state !== 'active') void flush() })
    if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flush() })
      window.addEventListener('pagehide', () => void flush())
    }
  } catch { /* no listeners: the timer still flushes */ }
}

function schedule(): void {
  if (timer) return
  timer = setTimeout(() => {
    timer = null
    void flush()
  }, ANALYTICS_FLUSH_MS)
}

/** Record one event. Never throws; a no-op when analytics is off. */
export function track(name: AnalyticsEventName, props: AnalyticsProps = {}): void {
  try {
    if (isDisabled()) return
    if (JSON.stringify(props).length > MAX_PROPS_CHARS) props = {}
    buffer.push({ name, props, session: currentSessionId() })
    if (buffer.length > MAX_BUFFER) buffer.splice(0, buffer.length - MAX_BUFFER)
    listen()
    schedule()
  } catch { /* never break the app for metrics */ }
}

/** PostgREST / Postgres "no such table" (the migration isn't applied yet). */
function isMissingTable(error: { code?: string; message?: string }): boolean {
  return error.code === 'PGRST205' || error.code === '42P01'
    || (/app_events/.test(error.message ?? '') && /not find|does not exist/i.test(error.message ?? ''))
}

/** Send everything buffered now (one insert per MAX_BATCH events). Never throws. */
export function flush(): Promise<void> {
  if (flushing) return flushing
  // Keep the buffer while the server is down; it is sent once it answers again (#289).
  if (isServerDown()) return Promise.resolve()
  if (timer) { clearTimeout(timer); timer = null }
  flushing = (async () => {
    try {
      const id = await loadAnonId()
      const version = currentAppVersion()
      while (buffer.length && !disabled) {
        const batch = buffer.splice(0, MAX_BATCH).map(e => ({
          name: e.name, props: e.props, anon_id: id, platform: Platform.OS, session_id: e.session, app_version: version,
        }))
        const { error } = await supabase.from('app_events').insert(batch)
        if (error) {
          if (isMissingTable(error)) { disabled = true; buffer = [] }
          break // anything else: drop this batch, keep the rest for next time
        }
      }
    } catch { /* network etc.: dropped */ }
    finally {
      flushing = null
      if (buffer.length && !disabled) schedule()
    }
  })()
  return flushing
}

/**
 * Whether coming back should open a new session: none yet, the account changed, or the app was
 * hidden / in the background for longer than SESSION_IDLE_MS. Pure; exported for tests.
 */
export function needsNewSession(
  current: { userId: string | null } | null,
  userId: string | null,
  hiddenSince: number | null,
  now: number,
): boolean {
  if (!current) return true
  if (current.userId !== userId) return true
  return hiddenSince !== null && now - hiddenSince > SESSION_IDLE_MS
}

/** The screen type a route stands for: groups and `index` dropped, params kept as written (`/event/[id]`). Pure. */
export function screenPattern(segments: readonly string[]): string {
  const parts = segments.filter(s => !(s.startsWith('(') && s.endsWith(')')) && s !== 'index')
  return '/' + parts.join('/')
}

function webReferrer(): string | null {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null
  try {
    const ref = document.referrer
    if (!ref) return 'direct'
    const host = new URL(ref).host
    if (typeof window !== 'undefined' && host === window.location.host) return 'internal'
    return /google|bing|duckduckgo|yahoo/.test(host) ? 'search' : 'link'
  } catch { return null }
}

function openSession(cold: boolean): void {
  if (isDisabled()) return
  session = { id: pendingSessionId ?? randomId(), userId: sessionUser }
  pendingSessionId = null
  // Light or dark this run (Settings → Display → Appearance, or the device's own setting).
  const props: AnalyticsProps = { cold, scheme: colorScheme }
  // A crawler-like browser (#331): labelled so first-visit numbers can leave it out.
  if (isBotAgent(browserAgent())) props.bot = true
  if (cold) {
    const ref = webReferrer()
    if (ref) props.referrer = ref
  }
  track(ANALYTICS_EVENTS.sessionStart, props)
  // A session reopened on the same screen (back after 30 min, another account) says where it is (#326).
  if (screen && screenSessionId !== session.id) {
    screenSessionId = session.id
    track(ANALYTICS_EVENTS.screenView, { screen })
  }
}

/** One heartbeat for the open session. Never throws; stops for good if the function is missing. */
async function heartbeat(): Promise<void> {
  try {
    // While the server is down a heartbeat only waits on it (#289: one tab sent 1,868 in the outage).
    if (isDisabled() || heartbeatMissing || !visible || !session || isServerDown()) return
    const id = await loadAnonId()
    const current = session
    if (!current) return
    const { error } = await supabase.rpc('app_heartbeat', {
      p_session: current.id,
      p_anon: id,
      p_platform: Platform.OS,
      p_version: currentAppVersion(),
      p_screen: screen ?? undefined,
    })
    if (error && (error.code === 'PGRST202' || /app_heartbeat/.test(error.message ?? ''))) heartbeatMissing = true
  } catch { /* offline etc.: the next one tries again */ }
}

function startHeartbeat(): void {
  stopHeartbeat()
  heartbeatTimer = setInterval(() => { void heartbeat() }, HEARTBEAT_MS)
}

function stopHeartbeat(): void {
  if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null }
}

function onShown(): void {
  if (visible) return
  visible = true
  const cold = !session
  if (needsNewSession(session, sessionUser, hiddenAt, Date.now())) openSession(cold)
  hiddenAt = null
  void heartbeat()
  startHeartbeat()
}

function onHidden(): void {
  if (!visible) return
  visible = false
  hiddenAt = Date.now()
  stopHeartbeat()
  void flush()
}

/**
 * Open the first session and keep heartbeats going while the app is visible. Call once, from the
 * root layout, after the session (signed-in user) is known. A no-op when analytics is off.
 */
export function startUsageTracking(userId: string | null): void {
  try {
    if (started || isDisabled()) return
    started = true
    sessionUser = userId
    AppState.addEventListener('change', state => { if (state === 'active') onShown(); else onHidden() })
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') onHidden(); else onShown() })
    }
    const shown = Platform.OS === 'web' && typeof document !== 'undefined'
      ? document.visibilityState !== 'hidden'
      : AppState.currentState === 'active' || AppState.currentState == null
    if (shown) onShown()
  } catch { /* never break the app for metrics */ }
}

/** The signed-in account changed (sign in / out): the next activity is a new session. */
export function setUsageUser(userId: string | null): void {
  if (userId === sessionUser) return
  sessionUser = userId
  if (!started || !visible || !session) return
  openSession(false)
  void heartbeat()
}

/** The screen type last noted (`screenPattern`, never an id), or null before the first one. */
export function currentScreen(): string | null {
  return screen
}

/** The screen type now on (`screenPattern`, or a tab's path); records a screen_view when it changes. */
export function noteScreen(pattern: string): void {
  try {
    if (pattern === screen) return
    const from = screen
    screen = pattern
    firstScreen ??= pattern
    screenSessionId = currentSessionId()
    track(ANALYTICS_EVENTS.screenView, from ? { screen: pattern, from } : { screen: pattern })
  } catch { /* never break the app for metrics */ }
}

/** Test-only: reset module state; `enabled` overrides the Jest / webdriver switch. */
export function __resetAnalytics(opts: { enabled?: boolean } = {}): void {
  if (timer) clearTimeout(timer)
  buffer = []
  timer = null
  flushing = null
  anonId = null
  anonIdLoading = null
  disabled = opts.enabled === undefined ? null : !opts.enabled
  stopHeartbeat()
  session = null
  sessionUser = null
  hiddenAt = null
  visible = false
  started = false
  heartbeatMissing = false
  screen = null
  screenSessionId = null
  firstScreen = null
  pendingSessionId = null
}

/** Test-only: the open session. */
export function __usageSession(): { id: string; userId: string | null } | null {
  return session
}

/** Test-only. */
export function __bufferedEvents(): readonly PendingEvent[] {
  return buffer
}

// Back from an outage (#289): record how long it lasted (the inserts during it couldn't land) and send what waited.
onServerRecovered((downForMs, cause) => {
  // wake_ms (#576): from the tab coming back (or the network returning) to the first answer.
  const woke = lastWakeAt()
  const wakeMs = woke != null && Date.now() - woke < 10 * 60_000 ? Math.round(Date.now() - woke) : undefined
  track(ANALYTICS_EVENTS.serverUnreachable, { ms: Math.round(downForMs), cause: cause ?? 'server', ...(wakeMs != null ? { wake_ms: wakeMs } : {}) })
  void flush()
})
