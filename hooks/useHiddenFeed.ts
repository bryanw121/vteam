import { useCallback, useMemo } from 'react'
import { useSession } from '../contexts/session'
import { notifyError } from '../utils/notify'
import { withHidden, withoutHidden } from '../utils/hiddenFeed'
import { changeSettings } from './settings/store'
import { useUserSettings } from './useUserSettings'
import type { HiddenFeedControls, HiddenFeedEntry } from '../types'

const NONE: HiddenFeedEntry[] = []

/**
 * What the signed-in player hid from their Events feed, and how to change it.
 * Stored in `user_settings.hidden_feed` (owner-only), so it follows them to
 * every device; each change is made to the list as last read and writes it whole,
 * optimistically (`changeSettings`). Guests have nothing hidden (hiding asks them to sign in first).
 */
export function useHiddenFeed(): HiddenFeedControls {
  const { userId } = useSession()
  const { settings } = useUserSettings()
  const entries = settings?.hidden_feed ?? NONE

  const write = useCallback((change: (list: HiddenFeedEntry[]) => HiddenFeedEntry[]) => {
    if (!userId) return
    changeSettings(userId, row => {
      const hidden_feed = change(row?.hidden_feed ?? NONE)
      return { show: { hidden_feed }, save: { hidden_feed } }
    }).catch(() => notifyError("Couldn't update what's hidden", 'Check your connection and try again.'))
  }, [userId])

  const hide = useCallback((...add: HiddenFeedEntry[]) => write(list => add.reduceRight((l, e) => withHidden(l, e), list)), [write])
  const unhide = useCallback((...drop: Pick<HiddenFeedEntry, 'kind' | 'key'>[]) => write(list => drop.reduce<HiddenFeedEntry[]>((l, e) => withoutHidden(l, e), list)), [write])
  const restore = useCallback((list: HiddenFeedEntry[]) => write(() => list), [write])

  return useMemo(() => ({ entries, hide, unhide, restore }), [entries, hide, unhide, restore])
}
