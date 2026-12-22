import { useCallback, useEffect, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { getPushState } from '../utils/pushAskPlatform'
import type { WebPushState } from '../types'

/**
 * Whether this phone lets VTeam send notifications, read again each time the app comes back (from the
 * phone's Settings, say). Null until known, and on the web, where `WebPushCard` reads the browser.
 */
export function usePushState() {
  const [state, setState] = useState<WebPushState | null>(null)
  const refresh = useCallback(() => {
    if (Platform.OS !== 'web') void getPushState().then(setState)
  }, [])
  useEffect(() => {
    if (Platform.OS === 'web') return
    refresh()
    const sub = AppState.addEventListener('change', s => { if (s === 'active') refresh() })
    return () => sub.remove()
  }, [refresh])
  return { state, refresh }
}
