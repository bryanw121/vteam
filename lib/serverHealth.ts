import { useSyncExternalStore } from 'react'
import { AppState, Platform, type NativeEventSubscription } from 'react-native'
import { classifyRequest, CONFIRM_OFFLINE_MS, HARD_TIMEOUT_MS, HEALTHY, nextHealth, nextProbeDelay, offlineHealth, READ_TIMEOUT_MS, requestTimeoutMs, type RequestOutcome, type ServerHealth } from '../utils/serverHealth'
import { APP_NAME } from '../constants/copy'

/**
 * Whether vteam's server is answering (#289), fed by every request the
 * Supabase client makes (`timedFetch`, below). Module-level like lib/toast, so
 * lib/query and lib/analytics read it directly. While `down`, focus refetches,
 * heartbeats and analytics flushes pause, ServerStatusBar says so, and a probe
 * (one tiny anon read) backs off from 15 s to 5 min; the first success makes it
 * `ok` again and runs the recovery listeners (stale screens refetch once).
 * Rules are pure in utils/serverHealth.
 */

let state: ServerHealth = HEALTHY
const listeners = new Set<() => void>()
const recoveredListeners = new Set<(downForMs: number, cause: ServerHealth['cause']) => void>()
let probeTimer: ReturnType<typeof setTimeout> | null = null
let probeAttempt = 0
/** Tries since the tab woke or the network came back; null when not in a wake burst (#576). */
let wakeAttempt: number | null = null
let wokeAt: number | null = null

/** When the tab last came back while the server looked unwell (#576), for the recovery metric. */
export function lastWakeAt(): number | null { return wokeAt }
let probing = false
let started = false
let appStateSub: NativeEventSubscription | null = null

function set(next: ServerHealth): void {
  if (next === state) return
  const prev = state
  state = next
  listeners.forEach(fn => fn())
  if (next.status === 'down' && prev.status !== 'down') {
    probeAttempt = 0
    scheduleProbe()
  }
  // A phone isn't told it lost its connection (a browser is): check soon after the first failure (#556).
  if (next.status === 'degraded' && next.cause === 'network' && Platform.OS !== 'web') scheduleProbe(CONFIRM_OFFLINE_MS)
  if (next.status === 'ok' && prev.status !== 'ok') {
    stopProbe()
    if (prev.status === 'down') {
      const downFor = prev.since !== null ? Date.now() - prev.since : 0
      recoveredListeners.forEach(fn => { try { fn(downFor, prev.cause) } catch { /* a listener never breaks recovery */ } })
    }
  }
}

let lastAnsweredMs: number | null = null
/** When the server last answered (#556), for "Showing what was saved at 4:12 PM". Null before the first answer this run. */
export function lastAnsweredAt(): number | null { return lastAnsweredMs }

/** Record one request's outcome. Called by `timedFetch`. */
export function reportRequest(outcome: RequestOutcome): void {
  ensureStarted()
  if (outcome === 'ok') lastAnsweredMs = Date.now()
  set(nextHealth(state, outcome, Date.now()))
}

export function serverHealth(): ServerHealth {
  return state
}

/** True while the server (or the device's connection) is down: skip background traffic. */
export function isServerDown(): boolean {
  return state.status === 'down'
}

export function subscribeServerHealth(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** Run `fn(downForMs, cause)` each time the state goes from down back to ok. */
export function onServerRecovered(fn: (downForMs: number, cause: ServerHealth['cause']) => void): () => void {
  recoveredListeners.add(fn)
  return () => { recoveredListeners.delete(fn) }
}

export function useServerHealth(): ServerHealth {
  return useSyncExternalStore(subscribeServerHealth, serverHealth, serverHealth)
}

/** When the next probe will run (ms since epoch), for "retrying in 30 s". Null when not probing. */
let nextProbeAt: number | null = null
export function nextProbeTime(): number | null {
  return nextProbeAt
}

function stopProbe(): void {
  if (probeTimer) { clearTimeout(probeTimer); probeTimer = null }
  nextProbeAt = null
}

function scheduleProbe(delay = nextProbeDelay(probeAttempt, wakeAttempt, Platform.OS !== 'web' && state.cause === 'network')): void {
  stopProbe()
  nextProbeAt = Date.now() + delay
  probeTimer = setTimeout(() => { void probeNow() }, delay)
  listeners.forEach(fn => fn())
}

/** Nobody is looking: the tab is hidden, or the phone app is in the background. */
function pageHidden(): boolean {
  if (Platform.OS !== 'web') return AppState.currentState === 'background'
  return typeof document !== 'undefined' && document.visibilityState === 'hidden'
}

/**
 * One tiny anon read (app_config, already read at startup). Its outcome goes
 * through reportRequest like any request (the fetch is the timed one), so a
 * success recovers. Also what the bar's Retry does.
 */
export async function probeNow(): Promise<void> {
  if (probing) return
  if (pageHidden()) { scheduleProbe(); return }
  probing = true
  stopProbe()
  try {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL
    const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
    if (!url || !key) return
    const res = await timedFetch(`${url}/rest/v1/app_config?select=min_version&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } }, READ_TIMEOUT_MS)
    await res.text().catch(() => '')
  } catch {
    // Reported by timedFetch.
  } finally {
    probing = false
    if (state.status === 'down') {
      if (wakeAttempt != null) wakeAttempt++
      else probeAttempt++
      scheduleProbe()
    } else {
      wakeAttempt = null
    }
  }
}

/**
 * The tab or the phone app came back, the network returned or the page was restored (#576): if the server looked
 * unwell, try now and then quickly (1 s, 2 s, 4 s) instead of waiting out the backoff.
 */
export function wake(): void {
  if (state.status === 'ok') return
  probeAttempt = 0
  wokeAt = Date.now()
  wakeAttempt = -1 // the try right now; a failure moves it to 0, the 1 s wait
  stopProbe()
  void probeNow()
}

/**
 * Web: the browser's own offline / online events. Phones have none without a native module (a
 * store build), so they check when the app comes back and every 15 s while offline (#556).
 */
function ensureStarted(): void {
  if (started) return
  started = true
  if (Platform.OS !== 'web') {
    try {
      appStateSub = AppState.addEventListener('change', s => { if (s === 'active') wake() })
    } catch { /* tests without AppState: requests still report */ }
    return
  }
  if (typeof window === 'undefined') return
  try {
    window.addEventListener('offline', () => set(offlineHealth(state, Date.now())))
    window.addEventListener('online', () => wake())
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake() })
    // A page restored from the back-forward cache: the same as coming back to the tab.
    window.addEventListener('pageshow', (e: PageTransitionEvent) => { if (e.persisted) wake() })
  } catch { /* no listeners: requests still report */ }
}

/** Error message of a request our time limit cut off (lib/toast reads it as a server failure). */
export const TIMEOUT_MESSAGE = `${APP_NAME} request timed out`

/**
 * The Supabase client's fetch (lib/supabase `global.fetch`): the same request,
 * reporting how it went. Two limits: past the soft one (utils/serverHealth
 * `requestTimeoutMs`: 15 s reads, 20 s writes) it counts as a timeout, so the
 * bar can show, but the request keeps waiting: a slow server that answers at
 * 18 s still gets its answer used. Past the hard one (`HARD_TIMEOUT_MS`, or
 * `hardMs`) it is cut off and rejects with TIMEOUT_MESSAGE. Storage uploads
 * have neither. The caller's own abort still works and counts as nothing.
 */
export async function timedFetch(input: RequestInfo | URL, init: RequestInit = {}, hardMs?: number): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const method = init.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')
  const soft = requestTimeoutMs(url, method)
  const hard = soft === null ? null : hardMs ?? HARD_TIMEOUT_MS
  const ours = new AbortController()
  let timedOut = false
  let reportedSlow = false
  const softTimer = soft === null || (hard !== null && soft >= hard) ? null : setTimeout(() => { reportedSlow = true; reportRequest('timeout') }, soft)
  const timer = hard === null ? null : setTimeout(() => { timedOut = true; ours.abort() }, hard)
  const theirs = init.signal
  const onTheirAbort = () => ours.abort()
  if (theirs) {
    if (theirs.aborted) ours.abort()
    else theirs.addEventListener('abort', onTheirAbort)
  }
  try {
    const res = await fetch(input, { ...init, signal: ours.signal })
    reportRequest(classifyRequest({ status: res.status }))
    return res
  } catch (e) {
    if (timedOut) {
      if (!reportedSlow) reportRequest('timeout')
      throw new Error(TIMEOUT_MESSAGE)
    }
    // An abort we didn't start (the caller's, or the page going away) says nothing about the server.
    if (!theirs?.aborted && (e as { name?: string })?.name !== 'AbortError') reportRequest(classifyRequest({ status: null }))
    throw e
  } finally {
    if (timer) clearTimeout(timer)
    if (softTimer) clearTimeout(softTimer)
    theirs?.removeEventListener('abort', onTheirAbort)
  }
}

/** Test-only. */
export function __resetServerHealth(): void {
  stopProbe()
  state = HEALTHY
  probeAttempt = 0
  wakeAttempt = null
  probing = false
  lastAnsweredMs = null
  if (appStateSub) { appStateSub.remove?.(); appStateSub = null; started = false }
  listeners.clear()
  recoveredListeners.clear()
}
