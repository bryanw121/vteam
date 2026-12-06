import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { STALE } from '../constants'
import { WHERE_API_PATH, WHERE_CLIENT_TIMEOUT_MS } from '../constants/feedRegions'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import { shareUrl } from '../constants/share'
import { track } from '../lib/analytics'
import { deviceNearestRegion, feedRegionReady, locationAskedBefore, markLocationAsked, pickedFeedRegion, pickedFeedRegionHow, setDeviceNearestRegion, setPickedFeedRegion, subscribeFeedRegion } from '../lib/feedRegionStore'
import { deviceRegion } from '../lib/deviceLocation'
import { queryKey, useQuery } from '../lib/query'
import { feedRegionName, isFeedRegion, locateOnOpen, regionSlug, resolveFeedRegion } from '../utils/feedRegion'
import { regionTimeZone, setCityTimeZone } from '../utils/cityTime'
import type { DeviceRegionResult, FeedCity, FeedRegionId } from '../types/feedRegion'
import { useUserSettings } from './useUserSettings'

export const WHERE_KEY = queryKey('where')

/**
 * The covered city nearest this viewer's network, from the app's own `/api/where` (the page's
 * origin on web, `WEB_ORIGIN` on native). Null when unknown, too far, or the host has no such
 * function (a static server answers with index.html). Never throws.
 */
export async function fetchNearestRegion(): Promise<FeedRegionId | null> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), WHERE_CLIENT_TIMEOUT_MS)
  try {
    const res = await fetch(shareUrl(WHERE_API_PATH), { signal: ctrl.signal })
    if (res.status !== 200 || !(res.headers.get('content-type') ?? '').includes('json')) return null
    const body = (await res.json()) as { region?: unknown } | null
    return isFeedRegion(body?.region) ? body.region : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Which city's outside games this viewer sees, why, and how to change it (#339). Order: a city
 * picked on this device; the profile's home city when vteam covers it; the nearest covered city
 * to the viewer's network; Austin. The network is only asked when the first two don't settle it.
 */
/** Once per visit: on open, vteam checks where the device is (unless a city was picked from the list). */
let followChecked = false

/**
 * Ask the device; remember it as nearest, and pick it when asked to (a tap), when following a
 * location pick, or on open (`onOpen`: anything but a city picked from the list).
 */
async function locateAndPick(ask: boolean, onOpen = false): Promise<DeviceRegionResult> {
  const result = await deviceRegion({ ask })
  if (result.kind === 'region') {
    setDeviceNearestRegion(result.region)
    // On open the caller already left a city picked from the list alone.
    if (ask || onOpen || pickedFeedRegionHow() === 'device') {
      const changed = pickedFeedRegion() !== result.region
      setPickedFeedRegion(result.region, 'device')
      if ((ask && !onOpen) || changed) track(ANALYTICS_EVENTS.feedCityChanged, { region: result.region, how: onOpen ? 'open' : ask ? 'device' : 'follow' })
    }
  }
  return result
}

/** Automated browsers (e2e, the shots flows) set the city themselves; they opt in with localStorage `vteam.locateOnOpen = on`. */
function isAutomatedBrowser(): boolean {
  try {
    if (typeof navigator === 'undefined' || !navigator.webdriver) return false
    return globalThis.localStorage?.getItem('vteam.locateOnOpen') !== 'on'
  } catch {
    return false
  }
}

/** Tests only. */
export function resetFeedCityFollowForTests(): void {
  followChecked = false
}

export function useFeedCity(): FeedCity {
  const { settings } = useUserSettings()
  const picked = useSyncExternalStore(subscribeFeedRegion, pickedFeedRegion, () => null)
  const deviceNearest = useSyncExternalStore(subscribeFeedRegion, deviceNearestRegion, () => null)

  // Where the device is, once per visit when vteam opens (Dec 5 2026): asked the first time on
  // this device, then read only when already allowed; a city picked from the list is left alone.
  useEffect(() => {
    if (followChecked) return
    followChecked = true
    void (async () => {
      await feedRegionReady()
      const askedBefore = await locationAskedBefore()
      const step = locateOnOpen({ how: pickedFeedRegionHow(), askedBefore, automated: isAutomatedBrowser() })
      if (step === 'skip') return
      if (step === 'ask') markLocationAsked()
      await locateAndPick(step === 'ask', true)
    })()
  }, [])
  const homeCity = settings?.home_city?.city_name ?? null
  const settled = !!picked || isFeedRegion(homeCity ? regionSlug(homeCity) : null)
  const where = useQuery(WHERE_KEY, fetchNearestRegion, { staleMs: STALE.where, enabled: !settled })
  const located = where.data ?? null
  const { region, source } = resolveFeedRegion({ picked, homeCity, located })
  // Game times show in this city's zone (#527). Set during render, not in an effect, so the
  // cards this render draws already use it; idempotent, so a re-render is free.
  setCityTimeZone(regionTimeZone(region))

  const pick = useCallback((next: FeedRegionId, how: 'list' | 'device') => {
    setPickedFeedRegion(next, how)
    track(ANALYTICS_EVENTS.feedCityChanged, { region: next, how })
  }, [])
  const locate = useCallback(() => locateAndPick(true), [])
  const nearest = deviceNearest ?? located

  return useMemo(
    () => ({ region, name: feedRegionName(region), source, nearest, pick, locate }),
    [region, source, nearest, pick, locate],
  )
}

/** Just the region id, for hooks that filter by it (the feed, programs, search). */
export function useFeedRegion(): string {
  return useFeedCity().region
}
