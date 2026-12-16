import { useCallback, useMemo } from 'react'
import { useSession } from '../contexts/session'
import { toast } from '../lib/toast'
import { changeSettings } from './settings/store'
import { useUserSettings } from './useUserSettings'
import type { SavedFeedFilter } from '../types'

const NONE: SavedFeedFilter[] = []

/**
 * Saved Events filters (#557), in `user_settings.saved_feed_filters` (owner-only), so they follow the
 * player to every device. Each change is made to the list as
 * last read and writes it whole, optimistically (`changeSettings`). Guests have none.
 */
export function useSavedFeedFilters() {
  const { userId } = useSession()
  const { settings } = useUserSettings()
  const list = settings?.saved_feed_filters ?? NONE

  const write = useCallback((change: (list: SavedFeedFilter[]) => SavedFeedFilter[]) => {
    if (!userId) return
    changeSettings(userId, row => {
      const saved_feed_filters = change(row?.saved_feed_filters ?? NONE)
      return { show: { saved_feed_filters }, save: { saved_feed_filters } }
    }).catch(e => toast.error("Couldn't save your filter", e))
  }, [userId])
  return useMemo(() => ({ list, write }), [list, write])
}
