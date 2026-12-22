import { useCallback, useState } from 'react'
import { useQuery } from '../lib/query'
import { STALE } from '../constants'
import { useSession } from '../contexts/session'
import { notifyError } from '../utils/notify'
import { DEFAULT_REMINDER_LEAD_MINUTES } from '../constants/notifications'
import { DEFAULT_GAME_ALERTS } from '../constants/gameAlerts'
import { fetchSettings } from './settings/api'
import { changeSettings, userSettingsKey } from './settings/store'
import type { GameAlertPrefs, MajorCity, ReminderLeadMinutes, SettingsChange } from '../types'

const TRY_AGAIN = 'Check your connection and try again.'

/**
 * The signed-in user's private settings (`user_settings`, owner-only RLS):
 * home city (which region's outside sessions the feed shows), the one-time
 * banners already seen, how long before an event reminders arrive, and what
 * they hid from the Events feed (`useHiddenFeed`), and the notification
 * switches `useMyProfile` reads from this same query (#224: one read, not two).
 * Guests have none; a missing row reads as defaults.
 * Every change goes through `changeSettings` (hooks/settings/store), which keeps the other columns.
 */
export function useUserSettings() {
  const { userId } = useSession()
  const [savingHomeCity, setSavingHomeCity] = useState(false)
  const query = useQuery(
    userId ? userSettingsKey(userId) : null,
    () => fetchSettings(userId as string),
    { staleMs: STALE.profile },
  )

  /** True once saved; a failure says so and is put back. */
  const save = useCallback(async (failed: string, change: () => SettingsChange): Promise<true | undefined> => {
    try {
      if (!userId) throw new Error('Signed out')
      await changeSettings(userId, change)
      return true
    } catch {
      notifyError(failed, TRY_AGAIN)
      return undefined
    }
  }, [userId])

  const setHomeCity = useCallback(async (city: MajorCity | null) => {
    setSavingHomeCity(true)
    const home_city_id = city?.id ?? null
    try {
      return await save("Couldn't save your home city", () => ({ show: { home_city_id, home_city: city }, save: { home_city_id } }))
    } finally { setSavingHomeCity(false) }
  }, [save])

  // Game reminders (Dec 5 2026): the list; the database keeps reminder_lead_minutes in step for older builds.
  const setReminderLeads = useCallback((leads: ReminderLeadMinutes[]) => save("Couldn't save your reminders", () => ({
    show: { reminder_leads: leads, reminder_lead_minutes: leads.length ? Math.min(...leads) : DEFAULT_REMINDER_LEAD_MINUTES },
    save: { reminder_leads: leads },
  })), [save])

  // New game alerts (#170): the whole object is written; the card debounces taps.
  const setGameAlerts = useCallback((prefs: GameAlertPrefs) => save("Couldn't save your game alerts", () => (
    { show: { game_alerts: prefs }, save: { game_alerts: prefs } }
  )), [save])

  return {
    settings: query.data,
    gameAlerts: query.data?.game_alerts ?? DEFAULT_GAME_ALERTS,
    setGameAlerts,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    setHomeCity,
    savingHomeCity,
    setReminderLeads,
  }
}

/** Record a one-time banner as seen on the account (best effort; the device copy is the fallback). */
export async function markBannerSeenOnAccount(userId: string, bannerId: string): Promise<void> {
  try {
    await changeSettings(userId, row => {
      const seen = row?.seen_banners ?? []
      if (seen.includes(bannerId)) return null
      const seen_banners = [...seen, bannerId]
      return { show: { seen_banners }, save: { seen_banners } }
    }, { keep: true })
  } catch (e) {
    console.warn('[banners] could not save seen banner on account:', (e as Error).message)
  }
}
