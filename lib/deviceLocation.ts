import type { DeviceRegionResult } from '../types/feedRegion'

/** The phone apps have no location module yet (next store build): web only for now. */
export function canLocateDevice(): boolean {
  return false
}

export async function deviceRegion(_: { ask: boolean }): Promise<DeviceRegionResult> {
  return { kind: 'unavailable' }
}
