import { useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { getQueryData, setQueryData, useMutation } from '../lib/query'
import { useSession } from '../contexts/session'
import { toast } from '../lib/toast'
import { useUserSettings, userSettingsKey } from './useUserSettings'
import type { SavedFeedFilter, UserSettings } from '../types'

const NONE: SavedFeedFilter[] = []

/**
 * Saved Events filters (#557), in `user_settings.saved_feed_filters` (owner-only), so they follow the
 * player to every device. Each change writes the whole list, optimistically. Guests have none.
 */
export function useSavedFeedFilters() {
  const { userId } = useSession()
  const { settings } = useUserSettings()
  const list = settings?.saved_feed_filters ?? NONE

  const save = useMutation(
    async (next: SavedFeedFilter[]) => {
      if (!userId) throw new Error('Sign in to save filters')
      const { error } = await supabase
        .from('user_settings')
        .upsert({ user_id: userId, saved_feed_filters: next, updated_at: new Date().toISOString() } as never, { onConflict: 'user_id' })
      if (error) throw error
      return true
    },
    {
      onMutate: next => {
        if (!userId) return
        const key = userSettingsKey(userId)
        const before = getQueryData<UserSettings | null>(key)
        if (!before) return
        setQueryData<UserSettings | null>(key, { ...before, saved_feed_filters: next })
        return () => setQueryData(key, before)
      },
      onError: e => toast.error("Couldn't save your filter", e),
    },
  )
  const mutate = save.mutate
  // The latest list from the cache, so two quick changes both land.
  const current = useCallback(
    () => (userId ? getQueryData<UserSettings | null>(userSettingsKey(userId))?.saved_feed_filters : undefined) ?? NONE,
    [userId],
  )
  const write = useCallback((change: (list: SavedFeedFilter[]) => SavedFeedFilter[]) => mutate(change(current())), [mutate, current])
  return useMemo(() => ({ list, write }), [list, write])
}
