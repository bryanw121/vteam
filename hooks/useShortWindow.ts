import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'

/**
 * Web: a phone on its side (or a desktop window that low), where a page's cover, the bars and the
 * footer leave no room for the page itself. Wider than tall on purpose: an upright phone with its
 * keyboard open is short too, and a cover that shrank then would jump on every tap in a field.
 */
const QUERY = '(max-height: 499px) and (orientation: landscape)'
const list = () => (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null)

function subscribe(onChange: () => void) {
  const m = list()
  m?.addEventListener('change', onChange)
  return () => m?.removeEventListener('change', onChange)
}

export function useShortWindow(): boolean {
  return useSyncExternalStore(subscribe, () => list()?.matches ?? false, () => false)
}
