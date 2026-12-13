import { DEVICE_LOCATION_MAX_AGE_MS, DEVICE_LOCATION_TIMEOUT_MS } from '../constants/feedRegions'
import { nearestFeedRegion } from '../utils/feedRegion'
import { rememberHere } from './hereLocation'
import type { DeviceRegionResult } from '../types/feedRegion'

/** Whether this browser has a location API ("Use my location" is offered only then). */
export function canLocateDevice(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.geolocation
}

/** Whether the browser already lets vteam read the location, so asking won't show a prompt. */
async function alreadyAllowed(): Promise<boolean> {
  try {
    const status = await navigator.permissions?.query({ name: 'geolocation' as PermissionName })
    return status?.state === 'granted'
  } catch {
    return false
  }
}

/**
 * The covered city nearest the device. `ask: true` only from a tap ("Use my location"): it may
 * show the browser's prompt. `ask: false` (a location pick re-checked on a new visit) reads the
 * position only when it is already allowed, and never prompts. A fresh position (at most a
 * minute old), never a stored one: the old 10-minute cache kept a Dallas fix after a drive to
 * Austin (Nov 30 2026). The position picks the city and, rounded to about 1 km and kept in memory
 * for this visit, says how far each game is (#709, lib/hereLocation); it is never stored.
 */
export async function deviceRegion({ ask }: { ask: boolean }): Promise<DeviceRegionResult> {
  if (!canLocateDevice()) return { kind: 'unavailable' }
  if (!ask && !(await alreadyAllowed())) return { kind: 'unavailable' }
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      pos => {
        // Also how far each game is (#709): rounded, kept in memory only.
        rememberHere(pos.coords.latitude, pos.coords.longitude)
        const region = nearestFeedRegion(pos.coords.latitude, pos.coords.longitude)
        resolve(region ? { kind: 'region', region } : { kind: 'too-far' })
      },
      () => resolve({ kind: 'denied' }),
      { maximumAge: DEVICE_LOCATION_MAX_AGE_MS, timeout: DEVICE_LOCATION_TIMEOUT_MS, enableHighAccuracy: false },
    )
  })
}
