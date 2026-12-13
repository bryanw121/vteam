import { HERE_DECIMALS } from '../constants/feedRegions'
import type { HereLocation } from '../types/feedRegion'

/**
 * Where the device is, for "6.8 mi" on game cards and the Distance filter (#709). Only the fix
 * vteam already takes to pick the city (on open when location is allowed, or "Use my location";
 * `lib/deviceLocation`) lands here: nothing here asks for location. Rounded to about 1 km
 * (`HERE_DECIMALS`) and kept in memory for this visit: never written to storage, never sent in a
 * request (`__tests__/hereLocation.test.ts`), so the Privacy Policy's "never saved" stays true.
 */
let here: HereLocation | null = null
const listeners = new Set<() => void>()

function round(n: number): number {
  const f = 10 ** HERE_DECIMALS
  return Math.round(n * f) / f
}

/** Called by lib/deviceLocation with a fresh fix. */
export function rememberHere(latitude: number, longitude: number): void {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return
  const next = { latitude: round(latitude), longitude: round(longitude) }
  if (here && here.latitude === next.latitude && here.longitude === next.longitude) return
  here = next
  listeners.forEach(l => l())
}

export function hereLocation(): HereLocation | null {
  return here
}

export function subscribeHere(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Tests only. */
export function __resetHereForTests(): void {
  here = null
}
