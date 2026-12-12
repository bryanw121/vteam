import { useCallback, useEffect, useState } from 'react'
import { Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants from 'expo-constants'
import { useQuery, queryKey } from '../lib/query'
import { STALE } from '../constants/cache'
import { currentAppVersion, parseStoreLookup, storeUpdate } from '../utils/appVersion'
import type { StoreListing, StoreUpdate } from '../types'

const DISMISSED_KEY = 'vteam.storeUpdateDismissed'

/** The App Store's answer for this app: its live version and page. Null when it isn't listed or the lookup fails. */
async function fetchListing(): Promise<StoreListing | null> {
  const bundleId = Constants.expoConfig?.ios?.bundleIdentifier
  if (!bundleId) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(bundleId)}&country=us`, { signal: controller.signal })
    if (!res.ok) return null
    return parseStoreLookup(await res.json())
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The Events nudge (Dec 12 2026): on iPhone, a newer version of the app on the App Store than this
 * install. Apple's own listing is the source, so a release needs nothing set by hand; before the
 * app is listed, or on Android and the web (always current), there is nothing. `dismiss` hides it
 * until the next version. Too old to work at all is the full-screen block (useMinVersion).
 */
export function useStoreUpdate(): { update: StoreUpdate | null; dismiss: () => void } {
  const enabled = Platform.OS === 'ios'
  const { data } = useQuery(queryKey('storeVersion'), fetchListing, { staleMs: STALE.storeVersion, enabled })
  const [dismissed, setDismissed] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    if (!enabled) return
    let live = true
    AsyncStorage.getItem(DISMISSED_KEY).then(v => { if (live) setDismissed(v) }, () => { if (live) setDismissed(null) })
    return () => { live = false }
  }, [enabled])
  const update = enabled && dismissed !== undefined ? storeUpdate(currentAppVersion(), data, dismissed) : null
  const dismiss = useCallback(() => {
    if (!update) return
    setDismissed(update.version)
    void AsyncStorage.setItem(DISMISSED_KEY, update.version).catch(() => {})
  }, [update])
  return { update, dismiss }
}
