import { Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { parseStoredPick } from '../utils/feedRegion'
import type { FeedRegionId } from '../types/feedRegion'

/**
 * The city this device picked for outside games (the "Games around …" sheet or "Use my
 * location"), remembered on the device like the feed filters: web reads localStorage
 * synchronously, native loads AsyncStorage once in the background. Only the city id is kept,
 * never a location. Every access is guarded; storage that is missing or blocked means "no pick".
 */
const STORAGE_KEY = 'vteam.feedRegion'

let picked: FeedRegionId | null = null
let pickedHow: 'list' | 'device' | null = null
let loaded = false
/** Settles once the saved pick is known (at once on web; after AsyncStorage on native). */
let ready: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()

function webStorage(): Storage | null {
  if (Platform.OS !== 'web') return null
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

function load(): void {
  if (loaded) return
  loaded = true
  const store = webStorage()
  if (store) {
    try {
      const p = parseStoredPick(store.getItem(STORAGE_KEY))
      picked = p?.region ?? null
      pickedHow = p?.how ?? null
    } catch { picked = null }
    return
  }
  if (Platform.OS === 'web') return
  ready = AsyncStorage.getItem(STORAGE_KEY).then(raw => {
    // A pick made while this was loading wins over the stored one.
    if (picked) return
    const p = parseStoredPick(raw)
    picked = p?.region ?? null
    pickedHow = p?.how ?? null
    if (picked) listeners.forEach(l => l())
  }).catch(() => {})
}

/** Resolves once the saved pick has been read (native reads it in the background). */
export function feedRegionReady(): Promise<void> {
  load()
  return ready
}

/**
 * Whether this device was already asked for its location on open (Dec 5 2026: vteam checks
 * where you are when it opens). Asked once; after that only a tap on "Use my location" asks.
 * Only the fact that it asked is kept, never a location.
 */
const ASKED_KEY = 'vteam.locationAsked'
export async function locationAskedBefore(): Promise<boolean> {
  try {
    const store = webStorage()
    if (store) return store.getItem(ASKED_KEY) === '1'
    if (Platform.OS === 'web') return true
    return (await AsyncStorage.getItem(ASKED_KEY)) === '1'
  } catch {
    return true
  }
}
export function markLocationAsked(): void {
  try {
    const store = webStorage()
    if (store) store.setItem(ASKED_KEY, '1')
    else if (Platform.OS !== 'web') void AsyncStorage.setItem(ASKED_KEY, '1').catch(() => {})
  } catch { /* storage blocked: it may ask again next visit */ }
}

/** The picked city, or null. Stable between changes (for useSyncExternalStore). */
export function pickedFeedRegion(): FeedRegionId | null {
  load()
  return picked
}

export function subscribeFeedRegion(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** How the saved city was picked: from the list, or by "Use my location" (re-checked each visit). */
export function pickedFeedRegionHow(): 'list' | 'device' | null {
  load()
  return pickedHow
}

/** Remember a city on this device and tell every open screen. */
export function setPickedFeedRegion(region: FeedRegionId, how: 'list' | 'device' = 'list'): void {
  load()
  if (picked === region && pickedHow === how) return
  picked = region
  pickedHow = how
  const raw = JSON.stringify({ region, how })
  const store = webStorage()
  try {
    if (store) store.setItem(STORAGE_KEY, raw)
    else if (Platform.OS !== 'web') void AsyncStorage.setItem(STORAGE_KEY, raw).catch(() => {})
  } catch { /* private mode: the pick lasts for this visit */ }
  listeners.forEach(l => l())
}

/**
 * The covered city nearest the device, found this visit ("Use my location" or the re-check of a
 * location pick). Memory only, never saved: it is the "Nearest to you" mark, ahead of the
 * network's guess, which can be a whole city off.
 */
let deviceNearest: FeedRegionId | null = null
export function deviceNearestRegion(): FeedRegionId | null {
  return deviceNearest
}
export function setDeviceNearestRegion(region: FeedRegionId): void {
  if (deviceNearest === region) return
  deviceNearest = region
  listeners.forEach(l => l())
}

/** Tests only. */
export function resetFeedRegionStoreForTests(): void {
  picked = null
  pickedHow = null
  deviceNearest = null
  loaded = false
  ready = Promise.resolve()
  listeners.clear()
}
