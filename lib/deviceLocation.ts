import * as Location from 'expo-location'
import { DEVICE_LOCATION_MAX_AGE_MS, DEVICE_LOCATION_TIMEOUT_MS } from '../constants/feedRegions'
import { nearestFeedRegion } from '../utils/feedRegion'
import { rememberHere } from './hereLocation'
import type { DeviceRegionResult } from '../types/feedRegion'

/** The phone apps locate with expo-location (Dec 5 2026), only while open and only roughly. */
export function canLocateDevice(): boolean {
  return true
}

/**
 * The covered city nearest the phone. `ask: true` may show the system prompt (once on the first
 * open, or a tap on "Use my location"); `ask: false` reads only when already allowed. A rough,
 * fresh fix (at most a minute old), used to pick the city and, rounded to about 1 km and kept in
 * memory for this visit, to say how far each game is (#709, lib/hereLocation); never stored.
 */
export async function deviceRegion({ ask }: { ask: boolean }): Promise<DeviceRegionResult> {
  try {
    const current = await Location.getForegroundPermissionsAsync()
    let granted = current.granted
    if (!granted) {
      if (!ask || !current.canAskAgain) return ask ? { kind: 'denied', refused: true } : { kind: 'unavailable' }
      granted = (await Location.requestForegroundPermissionsAsync()).granted
      if (!granted) return { kind: 'denied', refused: true }
    }
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
      new Promise<null>(resolve => setTimeout(() => resolve(null), DEVICE_LOCATION_TIMEOUT_MS)),
    ])
    const fix = pos ?? await Location.getLastKnownPositionAsync({ maxAge: DEVICE_LOCATION_MAX_AGE_MS })
    if (!fix) return { kind: 'denied' }
    // Also how far each game is (#709): rounded, kept in memory only.
    rememberHere(fix.coords.latitude, fix.coords.longitude)
    const region = nearestFeedRegion(fix.coords.latitude, fix.coords.longitude)
    return region ? { kind: 'region', region } : { kind: 'too-far' }
  } catch {
    return { kind: 'unavailable' }
  }
}
