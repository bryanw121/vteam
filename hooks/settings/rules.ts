import { DEFAULT_REMINDER_LEAD_MINUTES } from '../../constants/notifications'
import type { SettingsPatch, UserSettings } from '../../types'

/** The private settings row's pure rules (#729): no React, no Supabase. */

/**
 * `prev` with only `patch`'s columns changed. Every other column is carried over by the spread, never
 * named one by one: copies that listed the columns dropped the one added later (`saved_feed_filters`),
 * and the next save then deleted it on the server. No row yet (null) starts from the defaults.
 */
export function mergeSettings(prev: UserSettings | null | undefined, userId: string, patch: SettingsPatch): UserSettings {
  const base: UserSettings = prev ?? {
    user_id: userId, seen_banners: [], home_city_id: null, home_city: null, reminder_lead_minutes: DEFAULT_REMINDER_LEAD_MINUTES,
  }
  return { ...base, ...patch }
}

/**
 * Undo of one failed change: puts back only the columns that still hold what it wrote, so a later
 * change to the same row (or the same list) stays.
 */
export function revertSettings(now: UserSettings, before: UserSettings | null, patch: SettingsPatch): UserSettings {
  const out: UserSettings = { ...now }
  for (const column of Object.keys(patch) as (keyof SettingsPatch)[]) {
    if (now[column] === patch[column]) Object.assign(out, { [column]: before?.[column] })
  }
  return out
}
