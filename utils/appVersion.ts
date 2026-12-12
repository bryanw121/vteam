import type { StoreListing, StoreUpdate } from '../types'
import Constants from 'expo-constants'

/** The installed app's version from app.json ("1.2.3"). */
export function currentAppVersion(): string {
  return Constants.expoConfig?.version ?? '0.0.0'
}

/**
 * Compare dotted version strings numerically: -1 if a < b, 0 if equal, 1 if a > b.
 * Missing parts count as 0 ("1.2" == "1.2.0"); non-numeric suffixes are ignored ("1.2.0-beta" == "1.2.0").
 */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const parse = (v: string) => v.split('-')[0].split('.').map(n => parseInt(n, 10) || 0)
  const pa = parse(a), pb = parse(b)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0, y = pb[i] ?? 0
    if (x !== y) return x < y ? -1 : 1
  }
  return 0
}

export function isBelowMinimum(current: string, minimum: string | null | undefined): boolean {
  if (!minimum) return false
  return compareVersions(current, minimum) < 0
}

/**
 * The Events nudge (Dec 12 2026): the App Store has a newer version than this install, and the
 * player hasn't dismissed that version. Nothing when the app isn't listed yet or the lookup failed.
 */
export function storeUpdate(current: string, listing: StoreListing | null | undefined, dismissed: string | null): StoreUpdate | null {
  if (!listing?.version || !listing.url) return null
  if (compareVersions(current, listing.version) >= 0) return null
  if (dismissed && compareVersions(dismissed, listing.version) >= 0) return null
  return { version: listing.version, url: listing.url }
}

/** Parse an iTunes lookup answer (`itunes.apple.com/lookup?bundleId=…`) into the listing, or null. */
export function parseStoreLookup(json: unknown): StoreListing | null {
  const r = (json as { results?: { version?: unknown; trackViewUrl?: unknown }[] } | null)?.results?.[0]
  if (!r || typeof r.version !== 'string' || typeof r.trackViewUrl !== 'string') return null
  if (!/^https:\/\/apps\.apple\.com\//.test(r.trackViewUrl)) return null
  return { version: r.version, url: r.trackViewUrl }
}
