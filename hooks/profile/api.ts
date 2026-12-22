import { supabase } from '../../lib/supabase'
import { EVENT_CARD_LIST_SELECT_MINIMAL } from '../../constants'
import { USER_BADGE_SELECT } from '../../constants/selects'
import { resolveProfileAvatarUriWithError } from '../../utils'
import { countCheers } from '../../utils/cheers'
import { normalizeProfileRow, toBadgeArtMap } from './rules'
import type {
  BadgeArt, BadgeArtMap, CheersReceived, CheersSummary, CheerType, EventWithDetails, Profile, ProfilePatch,
  ReportUserInput, UserBadge, UserProfileData,
} from '../../types'

/**
 * Profile Supabase calls (refactor 5/12), modeled on hooks/tournament/api.ts: explicit columns, typed
 * results, and a THROW on a Supabase `{ error }`. My profile and another player's, cheers, points,
 * badges, reports and the games I host next. The Profile tab is in every first visit's scripts, so
 * the paged history lives apart in hooks/history/api.ts.
 */

// ─── Profiles ─────────────────────────────────────────────────────────────────

/**
 * The columns every screen needs from a profile (own or someone else's): the
 * public ones. Never includes `is_admin` or `notification_prefs`.
 */
export const PROFILE_BRIEF_SELECT =
  'id, username, first_name, last_name, avatar_url, position, skill_level, created_at, selected_border, selected_card_bg, bio'

/** The signed-in user's own `profiles` row (public columns). */
export async function fetchMyProfileRow(userId: string): Promise<Partial<Profile>> {
  const { data, error } = await supabase.from('profiles').select(PROFILE_BRIEF_SELECT).eq('id', userId).single()
  if (error) throw error
  return data as Partial<Profile>
}

/** Saves public columns on the viewer's own row. */
export async function updateMyProfile(userId: string, patch: Omit<ProfilePatch, 'notification_prefs'>): Promise<void> {
  const { error } = await supabase.from('profiles').update(patch).eq('id', userId)
  if (error) throw error
}

/** Saves the viewer's private notification switches (`user_settings`, owner-only RLS). */
export async function saveNotificationPrefs(userId: string, notification_prefs: ProfilePatch['notification_prefs']): Promise<void> {
  const { error } = await supabase
    .from('user_settings')
    .upsert({ user_id: userId, notification_prefs, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) throw error
}

/**
 * Another player's public profile (#185): the row, cheers received and the
 * badges they show, in parallel. Resolves to `null` when there is no such
 * profile; any other failure throws, so the screen can tell "not found" from
 * "couldn't load" and offer Retry.
 */
export async function fetchUserProfile(id: string): Promise<UserProfileData | null> {
  const [profileRes, cheersRes, badgesRes] = await Promise.all([
    supabase.from('profiles').select(PROFILE_BRIEF_SELECT).eq('id', id).maybeSingle(),
    supabase.from('cheers').select('id', { count: 'exact', head: true }).eq('receiver_id', id),
    supabase.from('user_badges')
      .select(USER_BADGE_SELECT)
      .eq('user_id', id)
      .not('display_order', 'is', null)
      .order('display_order', { ascending: true }),
  ])
  if (profileRes.error) throw profileRes.error
  if (!profileRes.data) return null
  if (cheersRes.error) throw cheersRes.error
  if (badgesRes.error) throw badgesRes.error
  const profile = normalizeProfileRow(profileRes.data as Partial<Profile>)
  const { uri } = await resolveProfileAvatarUriWithError(profile.avatar_url)
  return {
    profile,
    avatarUri: uri,
    totalCheers: cheersRes.count ?? 0,
    displayBadges: (badgesRes.data ?? []) as UserBadge[],
  }
}

/**
 * Report a player (#243) through `report_user()`: signed-in only, never yourself, 10 a day,
 * one open report per person and context. Returns the report's id.
 */
export async function sendUserReport(input: ReportUserInput): Promise<string> {
  const { data, error } = await supabase.rpc('report_user', {
    p_target: input.targetId,
    p_kind: input.kind,
    p_context_id: (input.contextId ?? null) as string,
    p_reason: input.reason,
    p_details: input.details?.trim() || undefined,
  })
  if (error) throw error
  return data as string
}

// ─── Cheers and points ────────────────────────────────────────────────────────

/** The cheers a player received: how many in all, and how many of each type. */
export async function fetchCheersReceived(userId: string): Promise<CheersReceived> {
  const { data, error } = await supabase.from('cheers').select('cheer_type').eq('receiver_id', userId)
  if (error) throw error
  return countCheers((data ?? []) as { cheer_type: string }[])
}

/** Cheers the player received (by type) and how many they gave (#185). */
export async function fetchCheersSummary(userId: string): Promise<CheersSummary> {
  const [receivedRes, givenRes] = await Promise.all([
    supabase.from('cheers').select('cheer_type').eq('receiver_id', userId),
    supabase.from('cheers').select('id', { count: 'exact', head: true }).eq('giver_id', userId),
  ])
  if (receivedRes.error) throw receivedRes.error
  if (givenRes.error) throw givenRes.error
  const rows = (receivedRes.data ?? []) as { cheer_type: CheerType }[]
  const counts: Partial<Record<CheerType, number>> = {}
  for (const row of rows) counts[row.cheer_type] = (counts[row.cheer_type] ?? 0) + 1
  return { totalReceived: rows.length, totalGiven: givenRes.count ?? 0, counts }
}

/** A user's points balance (`point_balances`); no row yet reads as 0. */
export async function fetchPointsBalance(userId: string): Promise<number> {
  const { data, error } = await supabase
    .from('point_balances')
    .select('balance')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data?.balance ?? 0
}

// ─── Badges ───────────────────────────────────────────────────────────────────

/** A user's earned badges, pinned ones first. */
export async function fetchBadges(userId: string): Promise<UserBadge[]> {
  const { data, error } = await supabase
    .from('user_badges')
    .select(USER_BADGE_SELECT)
    .eq('user_id', userId)
    .order('display_order', { ascending: true, nullsFirst: false })
  if (error) throw error
  return (data ?? []) as UserBadge[]
}

/** Asks the server to award anything newly earned (#489); returns the badges it added or raised. */
export async function awardMyBadges(): Promise<UserBadge[]> {
  const { data, error } = await supabase.rpc('award_my_badges')
  if (error) throw error
  return (data ?? []) as UserBadge[]
}

/** Empties a display slot (1–3), leaving `exceptType` alone. */
export async function clearBadgeSlot(userId: string, slot: number, exceptType: string): Promise<void> {
  const { error } = await supabase
    .from('user_badges')
    .update({ display_order: null })
    .eq('user_id', userId)
    .eq('display_order', slot)
    .neq('badge_type', exceptType)
  if (error) throw error
}

/** Puts a badge in a display slot, or takes it off (null). */
export async function setBadgeSlot(userId: string, badgeType: string, slot: number | null, displayTier: number | null): Promise<void> {
  const { error } = await supabase
    .from('user_badges')
    .update({ display_order: slot, display_tier: displayTier })
    .eq('user_id', userId)
    .eq('badge_type', badgeType)
  if (error) throw error
}

const BADGE_ART_SELECT = 'badge_type, tier, image_url'
/** PostgREST "table not in the schema cache": the badge_art migration isn't applied yet. */
const MISSING_TABLE = 'PGRST205'

/** Generated badge art (#10) by badge type and tier; empty while the table is missing. */
export async function fetchBadgeArt(): Promise<BadgeArtMap> {
  const { data, error } = await supabase.from('badge_art').select(BADGE_ART_SELECT)
  if (error) {
    if (error.code === MISSING_TABLE) return {}
    throw error
  }
  return toBadgeArtMap((data ?? []) as BadgeArt[])
}

// ─── Games I host next ────────────────────────────────────────────────────────

/** The viewer's upcoming hosted events: few by nature, so one read (#185). */
export async function fetchUpcomingHosted(userId: string): Promise<EventWithDetails[]> {
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_CARD_LIST_SELECT_MINIMAL)
    .eq('created_by', userId)
    .is('cancelled_at', null)
    .gte('event_date', new Date().toISOString())
    .order('event_date', { ascending: true })
  if (error) throw error
  return (data ?? []) as EventWithDetails[]
}
