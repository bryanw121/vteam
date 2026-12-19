import { supabase } from '../../lib/supabase'
import { parseGameAlerts } from '../../utils/gameAlerts'
import { parseHiddenFeed } from '../../utils/hiddenFeed'
import { reminderLeadsOf } from '../../utils/reminderLeads'
import { parseSavedFilters } from '../../utils/savedFeedFilters'
import type { TablesInsert, UserSettings } from '../../types'

/**
 * Settings' Supabase calls (refactor 2/12 and 6/12, ideas/refactor-plan.md), modeled on
 * hooks/tournament/api.ts: explicit columns, typed results, a THROW on a Supabase `{ error }`.
 */

/** Saves a feedback form (Settings → Feedback) and returns the new row's id, for the email to the team. */
export async function insertFeedback(row: TablesInsert<'feedback_submissions'>): Promise<string> {
  const { data, error } = await supabase.from('feedback_submissions').insert(row).select('id').single()
  if (error) throw error
  return data.id
}

// ─── The private settings row (`user_settings`, owner-only RLS; useUserSettings) ──

const SETTINGS_SELECT = 'user_id, home_city_id, seen_banners, reminder_lead_minutes, reminder_leads, hidden_feed, saved_feed_filters, game_alerts, notification_prefs, home_city:major_cities(id, display_name, city_name, admin_region, country_code)'

/** The player's settings, parsed; null when they have no row yet (reads as defaults). */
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

/** Writes the given columns of the player's settings row (created if missing); the others stay as they are. */
export async function saveUserSettings(userId: string, patch: Omit<TablesInsert<'user_settings'>, 'user_id' | 'updated_at'>): Promise<void> {
  const { error } = await supabase
    .from('user_settings')
    .upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) throw error
}
