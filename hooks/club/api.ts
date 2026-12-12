import { supabase } from '../../lib/supabase'
import { queryKey } from '../../lib/query'
import type { ClubListItem, OwnedClubOption, PollOptionWithVoters, PollVoter, TablesInsert } from '../../types'

/**
 * Club Supabase calls, modeled on hooks/tournament/api.ts: explicit columns, typed results, and a
 * THROW on a Supabase `{ error }`. Polls' games (#673); the Clubs list, Create club and the clubs a
 * host owns (refactor 2/12). More club calls move here in refactor row 4 (ideas/refactor-plan.md).
 */

export const pollKeys = {
  option: (optionId: string) => queryKey('poll', optionId, 'option'),
}

/**
 * A poll option's label and who picked it, with what an avatar needs (oldest vote first).
 * Members read options and votes (RLS); null when the option is gone or not visible.
 */
export async function fetchPollOption(optionId: string): Promise<PollOptionWithVoters | null> {
  const { data, error } = await supabase
    .from('club_poll_options')
    .select('id, label, starts_at, club_poll_votes(user_id, created_at, profiles(id, username, first_name, last_name, avatar_url))')
    .eq('id', optionId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const row = data as unknown as { id: string; label: string; starts_at: string | null; club_poll_votes: (PollVoter & { created_at: string })[] | null }
  const voters = [...(row.club_poll_votes ?? [])]
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0))
    .map(({ user_id, profiles }) => ({ user_id, profiles }))
  return { id: row.id, label: row.label, starts_at: row.starts_at, voters }
}

/**
 * Links the game made from a poll and, with `notify`, tells the members who picked `optionId`
 * (`link_poll_event`, 4 arguments). Returns how many were told.
 */
export async function linkPollGame(postId: string, eventId: string, optionId: string | null, notify: boolean): Promise<number> {
  if (!optionId) {
    // No option (an older link): link only, as the 2-argument version always has.
    const { error } = await supabase.rpc('link_poll_event', { p_post_id: postId, p_event_id: eventId })
    if (error) throw error
    return 0
  }
  const { data, error } = await supabase.rpc('link_poll_event', {
    p_post_id: postId, p_event_id: eventId, p_option_id: optionId, p_notify_voters: notify,
  })
  if (error) throw error
  return typeof data === 'number' ? data : 0
}

// ─── Clubs list, create, owned (refactor 2/12) ────────────────────────────────

/** List payload: member count; membership embed is added when signed in. */
export const CLUB_LIST_SELECT_BASE =
  'id, name, description, membership_type, created_by, avatar_url, cover_url, colors, color_layout, created_at, major_city_id, major_cities (id, display_name, city_name, admin_region, country_code), club_members(count)'

export const CLUB_LIST_MY_MEMBERSHIP = 'my_membership:club_members(club_id, user_id, role, joined_at)'

/** The Clubs tab's list, newest first; signed in, each club carries the viewer's own membership row. */
export async function fetchClubList(userId: string | null): Promise<ClubListItem[]> {
  let query = supabase
    .from('clubs')
    .select(userId ? `${CLUB_LIST_SELECT_BASE}, ${CLUB_LIST_MY_MEMBERSHIP}` : CLUB_LIST_SELECT_BASE)
    .order('created_at', { ascending: false })
  if (userId) query = query.eq('my_membership.user_id', userId)
  const { data, error } = await query
  if (error) throw error
  return (data ?? []) as unknown as ClubListItem[]
}

/** Creates a club and returns its id (null if the insert returned no row). */
export async function createClub(row: TablesInsert<'clubs'>): Promise<string | null> {
  const { data, error } = await supabase
    .from('clubs')
    .insert(row)
    .select('id')
    .single()
  if (error) throw error
  return data?.id ?? null
}

/** Clubs the viewer owns (a host can attach a game or a Squarespace store to one). Key: queryKey('clubs', 'owned', userId). */
export async function fetchOwnedClubs(userId: string): Promise<OwnedClubOption[]> {
  const { data, error } = await supabase
    .from('club_members')
    .select('club_id, clubs (id, name)')
    .eq('user_id', userId)
    .eq('role', 'owner')
  if (error) throw error
  return ((data ?? []) as { clubs: OwnedClubOption | null }[])
    .map(m => m.clubs)
    .filter((c): c is OwnedClubOption => !!c)
}
