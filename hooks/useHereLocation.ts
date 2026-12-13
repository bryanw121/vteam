import { useSyncExternalStore } from 'react'
import { hereLocation, subscribeHere } from '../lib/hereLocation'
import type { HereLocation } from '../types/feedRegion'

/** Where the device is this visit, rounded to about 1 km (#709); null until a fix was taken. Never asks. */
export function useHereLocation(): HereLocation | null {
  return useSyncExternalStore(subscribeHere, hereLocation, () => null)
}
