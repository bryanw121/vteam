import { useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { getQueryData, queryKey, setQueryData, useMutation, useQuery } from '../lib/query'
import { STALE } from '../constants'
import { useSession } from '../contexts/session'
import { notifyError } from '../utils/notify'
import { DEFAULT_REMINDER_LEAD_MINUTES } from '../constants/notifications'
import { parseHiddenFeed } from '../utils/hiddenFeed'
import { parseSavedFilters } from '../utils/savedFeedFilters'
import { reminderLeadsOf } from '../utils/reminderLeads'
import { parseGameAlerts } from '../utils/gameAlerts'
import { DEFAULT_GAME_ALERTS } from '../constants/gameAlerts'
import type { GameAlertPrefs, MajorCity, ReminderLeadMinutes, UserSettings } from '../types'

/**
 * The signed-in user's private settings (`user_settings`, owner-only RLS):
 * home city (which region's outside sessions the feed shows), the one-time
 * banners already seen, how long before an event reminders arrive, and what
 * they hid from the Events feed (`useHiddenFeed`), and the notification
 * switches `useMyProfile` reads from this same query (#224: one read, not two).
 * Guests have none; a missing row reads as defaults.
 */
const SETTINGS_SELECT = 'user_id, home_city_id, seen_banners, reminder_lead_minutes, reminder_leads, hidden_feed, saved_feed_filters, game_alerts, notification_prefs, home_city:major_cities(id, display_name, city_name, admin_region, country_code)'

export const userSettingsKey = (userId: string) => queryKey('settings', userId)

export async function fetchSettings(userId: string): Promise<UserSettings | null> {
  const { data, error } = await supabase.from('user_settings').select(SETTINGS_SELECT).eq('user_id', userId).maybeSingle()
  if (error) throw error
  if (!data) return null
  const row = data as unknown as Omit<UserSettings, 'hidden_feed' | 'game_alerts' | 'reminder_leads' | 'saved_feed_filters'> & { hidden_feed: unknown; game_alerts?: unknown; reminder_leads?: unknown; saved_feed_filters?: unknown }
  return {
    ...row,
    reminder_leads: reminderLeadsOf(row.reminder_leads),
    hidden_feed: parseHiddenFeed(row.hidden_feed),
    saved_feed_filters: parseSavedFilters(row.saved_feed_filters),
    game_alerts: parseGameAlerts(row.game_alerts),
  }
}

export function useUserSettings() {
  const { userId } = useSession()
  const query = useQuery(
    userId ? userSettingsKey(userId) : null,
    () => fetchSettings(userId as string),
    { staleMs: STALE.profile },
  )

  const homeCity = useMutation(
    async (city: MajorCity | null) => {
      if (!userId) throw new Error('Sign in to set a home city')
      const { error } = await supabase
        .from('user_settings')
        .upsert({ user_id: userId, home_city_id: city?.id ?? null, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      if (error) throw error
      return true
    },
    {
      onMutate: city => {
        if (!userId) return
        const key = userSettingsKey(userId)
        const before = getQueryData<UserSettings | null>(key)
        setQueryData<UserSettings | null>(key, prev => ({
          user_id: userId,
          seen_banners: prev?.seen_banners ?? [],
          reminder_lead_minutes: prev?.reminder_lead_minutes ?? DEFAULT_REMINDER_LEAD_MINUTES,
          reminder_leads: prev?.reminder_leads,
          home_city_id: city?.id ?? null,
          home_city: city ?? null,
          hidden_feed: prev?.hidden_feed ?? [],
          notification_prefs: prev?.notification_prefs ?? null,
          game_alerts: prev?.game_alerts,
        }))
        return () => setQueryData(key, before ?? null)
      },
      onError: () => notifyError("Couldn't save your home city", 'Check your connection and try again.'),
    },
  )
  const homeCityMutate = homeCity.mutate
  const setHomeCity = useCallback((city: MajorCity | null) => homeCityMutate(city), [homeCityMutate])

  // Game reminders (Dec 5 2026): the list; the database keeps reminder_lead_minutes in step for older builds.
  const reminderLeads = useMutation(
    async (leads: ReminderLeadMinutes[]) => {
      if (!userId) throw new Error('Sign in to set reminders')
      const { error } = await supabase
        .from('user_settings')
        .upsert({ user_id: userId, reminder_leads: leads, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      if (error) throw error
      return true
    },
    {
      onMutate: leads => {
        if (!userId) return
        const key = userSettingsKey(userId)
        const before = getQueryData<UserSettings | null>(key)
        setQueryData<UserSettings | null>(key, prev => ({
          user_id: userId,
          seen_banners: prev?.seen_banners ?? [],
          home_city_id: prev?.home_city_id ?? null,
          home_city: prev?.home_city ?? null,
          reminder_lead_minutes: leads.length ? Math.min(...leads) : DEFAULT_REMINDER_LEAD_MINUTES,
          reminder_leads: leads,
          hidden_feed: prev?.hidden_feed ?? [],
          notification_prefs: prev?.notification_prefs ?? null,
          game_alerts: prev?.game_alerts,
        }))
        return () => setQueryData(key, before ?? null)
      },
      onError: () => notifyError("Couldn't save your reminders", 'Check your connection and try again.'),
    },
  )
  const reminderLeadsMutate = reminderLeads.mutate
  const setReminderLeads = useCallback((leads: ReminderLeadMinutes[]) => reminderLeadsMutate(leads), [reminderLeadsMutate])

  // New game alerts (#170): the whole object is written; the card debounces taps.
  const gameAlerts = useMutation(
    async (prefs: GameAlertPrefs) => {
      if (!userId) throw new Error('Sign in to set game alerts')
      const { error } = await supabase
        .from('user_settings')
        .upsert({ user_id: userId, game_alerts: prefs, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      if (error) throw error
      return true
    },
    {
      onMutate: prefs => {
        if (!userId) return
        const key = userSettingsKey(userId)
        const before = getQueryData<UserSettings | null>(key)
        setQueryData<UserSettings | null>(key, prev => ({
          user_id: userId,
          seen_banners: prev?.seen_banners ?? [],
          home_city_id: prev?.home_city_id ?? null,
          home_city: prev?.home_city ?? null,
          reminder_lead_minutes: prev?.reminder_lead_minutes ?? DEFAULT_REMINDER_LEAD_MINUTES,
          reminder_leads: prev?.reminder_leads,
          hidden_feed: prev?.hidden_feed ?? [],
          notification_prefs: prev?.notification_prefs ?? null,
          game_alerts: prefs,
        }))
        return () => setQueryData(key, before ?? null)
      },
      onError: () => notifyError("Couldn't save your game alerts", 'Check your connection and try again.'),
    },
  )
  const gameAlertsMutate = gameAlerts.mutate
  const setGameAlerts = useCallback((prefs: GameAlertPrefs) => gameAlertsMutate(prefs), [gameAlertsMutate])

  return {
    settings: query.data,
    gameAlerts: query.data?.game_alerts ?? DEFAULT_GAME_ALERTS,
    setGameAlerts,
    isLoading: query.isLoading,
    error: query.error,
    setHomeCity,
    savingHomeCity: homeCity.isPending,
    setReminderLeads,
  }
}

/** Record a one-time banner as seen on the account (best effort; the device copy is the fallback). */
export async function markBannerSeenOnAccount(userId: string, bannerId: string): Promise<void> {
  const key = userSettingsKey(userId)
  const current = getQueryData<UserSettings | null>(key)
  const seen = current?.seen_banners ?? []
  if (seen.includes(bannerId)) return
  const next = [...seen, bannerId]
  if (current !== undefined) setQueryData<UserSettings | null>(key, prev => (prev ? { ...prev, seen_banners: next } : prev ?? null))
  const { error } = await supabase
    .from('user_settings')
    .upsert({ user_id: userId, seen_banners: next, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) console.warn('[banners] could not save seen banner on account:', error.message)
}
