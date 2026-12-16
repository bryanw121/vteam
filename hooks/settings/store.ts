import { getQueryData, prefetchQuery, queryKey, setQueryData } from '../../lib/query'
import { STALE } from '../../constants/cache'
import { fetchSettings, saveUserSettings } from './api'
import { mergeSettings, revertSettings } from './rules'
import type { SettingsChange, SettingsPatch, UserSettings } from '../../types'

/**
 * The one place that changes the cached settings row (#729, `__tests__/settingsKeep.test.tsx`).
 * `user_settings` holds whole lists (hidden sessions, saved filters, banners seen), and a save writes
 * the whole list, so a change is always made to the row as last read: never to a guess.
 */

export const userSettingsKey = (userId: string) => queryKey('settings', userId)

/** The row as cached: undefined until it has been read, null when the player has none yet. */
const cached = (userId: string) => getQueryData<UserSettings | null>(userSettingsKey(userId))

/** Shows `patch` at once; returns the undo, which leaves every other column and later changes alone. */
export function showSettings(userId: string, patch: SettingsPatch): () => void {
  const key = userSettingsKey(userId)
  const before = cached(userId) ?? null
  const shown = mergeSettings(before, userId, patch)
  setQueryData<UserSettings | null>(key, shown)
  return () => {
    const now = cached(userId)
    if (!now) return // signed out meanwhile
    setQueryData<UserSettings | null>(key, now === shown ? before : revertSettings(now, before, patch))
  }
}

/** Saves one after another per player, so the last list sent is the last one made. */
const queues = new Map<string, Promise<unknown>>()

/**
 * Changes the row: `change` gets it as last read (null: no row yet) and says what to show and save, or
 * null for nothing to do. Not read yet: reads it first, and throws without writing if that fails.
 * Throws what the server refused, after putting the change back (unless `keep`).
 */
export async function changeSettings(
  userId: string,
  change: (row: UserSettings | null) => SettingsChange | null,
  { keep = false }: { keep?: boolean } = {},
): Promise<void> {
  if (cached(userId) === undefined) {
    await prefetchQuery(userSettingsKey(userId), () => fetchSettings(userId), { staleMs: STALE.profile })
  }
  const row = cached(userId)
  if (row === undefined) throw new Error("Couldn't read your settings")
  const next = change(row)
  if (!next) return
  const undo = showSettings(userId, next.show)
  const saving = (queues.get(userId) ?? Promise.resolve()).then(() => saveUserSettings(userId, next.save))
  const settled = saving.catch(() => undefined)
  queues.set(userId, settled)
  try {
    await saving
  } catch (e) {
    if (!keep) undo()
    throw e
  } finally {
    if (queues.get(userId) === settled) queues.delete(userId)
  }
}
