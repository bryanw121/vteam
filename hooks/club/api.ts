import { supabase } from '../../lib/supabase'
import { queryKey } from '../../lib/query'
import { EVENT_CARD_LIST_SELECT, EVENT_CARD_MY_ATTENDANCE_SELECT } from '../../constants/events'
import { attachEventCardPreviews } from '../feed/api'
import type {
  ClubBrief, ClubDetailData, ClubListItem, ClubMembershipAction, ClubPostsData, ClubPostWithFeed,
  ClubWithDetails, CreatePollInput, EventWithDetails, OwnedClubOption, PollOptionWithVoters, PollVoter, TablesInsert, TablesUpdate,
} from '../../types'

/**
 * Club Supabase calls, modeled on hooks/tournament/api.ts: explicit columns, typed results, and a
 * THROW on a Supabase `{ error }`. Polls' games (#673); the Clubs list, Create club and the clubs a
 * host owns (refactor 2/12). Every other club call moved here in refactor 4/12: the club page, its updates, membership, edit, style, photos, delete, polls and the left rail's clubs.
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

// ─── Club page (refactor 4/12) ────────────────────────────────────────────────

const MEMBER_PROFILE = 'id, username, first_name, last_name, avatar_url, selected_border'

export const CLUB_POST_FEED_SELECT = `
  id, club_id, body, created_at, created_by,
  profiles:created_by (${MEMBER_PROFILE}),
  club_post_likes (count),
  club_post_comments (
    id, body, created_at, user_id,
    profiles:user_id (${MEMBER_PROFILE})
  ),
  club_polls (kind, multi, closes_at, event_id, club_poll_options (id, position, label, starts_at, club_poll_votes (user_id)))
`

/** The viewer's own like rows, embedded per post so no second round trip is needed. */
const MY_LIKES_EMBED = 'my_likes:club_post_likes (club_post_id)'

export const CLUB_DETAIL_SELECT =
  'id, name, description, membership_type, created_by, avatar_url, cover_url, colors, color_layout, created_at, major_city_id, location_name, location_address, latitude, longitude, place_id, major_cities (id, display_name, city_name, admin_region, country_code), club_members (club_id, user_id, role, joined_at, game_alerts, profiles (id, username, first_name, last_name, avatar_url))'

/**
 * Club header, upcoming events and past count in one parallel batch; attendee
 * previews are the only dependent request (they need the event ids).
 */
export async function fetchClubDetail(clubId: string, userId: string | null): Promise<ClubDetailData> {
  const nowIso = new Date().toISOString()
  let eventsQuery = supabase
    .from('events')
    .select(userId ? `${EVENT_CARD_LIST_SELECT}, ${EVENT_CARD_MY_ATTENDANCE_SELECT}` : EVENT_CARD_LIST_SELECT)
    .eq('club_id', clubId)
    .is('cancelled_at', null)
    .gte('event_date', nowIso)
    .order('event_date', { ascending: true })
  if (userId) eventsQuery = eventsQuery.eq('my_attendance.user_id', userId)

  const [clubRes, eventsRes, pastRes] = await Promise.all([
    supabase.from('clubs').select(CLUB_DETAIL_SELECT).eq('id', clubId).maybeSingle(),
    eventsQuery,
    supabase.from('events').select('id', { count: 'exact', head: true }).eq('club_id', clubId).is('cancelled_at', null).lt('event_date', nowIso),
  ])
  if (clubRes.error) throw clubRes.error
  if (eventsRes.error) throw eventsRes.error

  const club = (clubRes.data ?? null) as ClubWithDetails | null
  // The events select is chosen at runtime (with/without my_attendance), so PostgREST inference gives up.
  const upcomingEvents = club
    ? await attachEventCardPreviews((eventsRes.data ?? []) as unknown as EventWithDetails[])
    : []
  return { club, upcomingEvents, pastCount: pastRes.count ?? 0 }
}

/** The club's updates with the viewer's likes folded in. RLS returns nothing to non-members. */
export async function fetchClubPosts(clubId: string, userId: string): Promise<ClubPostsData> {
  const { data, error } = await supabase
    .from('club_posts')
    .select(`${CLUB_POST_FEED_SELECT}, ${MY_LIKES_EMBED}`)
    .eq('club_id', clubId)
    .eq('my_likes.user_id', userId)
    .order('created_at', { ascending: false })
    .order('created_at', { foreignTable: 'club_post_comments', ascending: true })
  if (error) throw error

  const rows = (data ?? []) as (ClubPostWithFeed & { my_likes?: { club_post_id: string }[] })[]
  const likedPostIds: string[] = []
  const posts = rows.map(({ my_likes, ...post }) => {
    if (my_likes && my_likes.length > 0) likedPostIds.push(post.id)
    return post as ClubPostWithFeed
  })
  return { posts, likedPostIds }
}

// ─── Owner writes: edit, style, photos, delete ────────────────────────────────

/** Saves the owner's edits to the `clubs` row (RLS: owners only). */
export async function updateClub(clubId: string, columns: TablesUpdate<'clubs'>): Promise<void> {
  const { error } = await supabase.from('clubs').update(columns).eq('id', clubId)
  if (error) throw error
}

/** Points the club's avatar or cover at a stored file's path. */
export async function setClubMediaPath(clubId: string, column: 'avatar_url' | 'cover_url', path: string): Promise<void> {
  const { error } = await supabase.from('clubs').update({ [column]: path }).eq('id', clubId)
  if (error) throw error
}

/** Deletes a club the viewer owns. */
export async function deleteClub(clubId: string): Promise<void> {
  const { error } = await supabase.from('clubs').delete().eq('id', clubId)
  if (error) throw error
}

// ─── Membership ───────────────────────────────────────────────────────────────

/** Write the viewer's own membership row. Throws on a Supabase error. */
export async function writeMembership(clubId: string, userId: string, action: ClubMembershipAction): Promise<void> {
  const { error } =
    action === 'join'
      ? await supabase.from('club_members').insert({ club_id: clubId, user_id: userId, role: 'member' })
      : await supabase.from('club_members').delete().eq('club_id', clubId).eq('user_id', userId)
  if (error) throw error
}

/** New game alerts for one club (#170), on the viewer's own membership row. */
export async function setClubGameAlerts(clubId: string, on: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_club_game_alerts', { p_club_id: clubId, p_on: on })
  if (error) throw error
}

/** The viewer's clubs, name and picture only, first 12 by join date (the desktop left rail). */
export async function fetchMyClubsBrief(userId: string): Promise<ClubBrief[]> {
  const { data, error } = await supabase
    .from('club_members')
    .select('club:clubs(id, name, avatar_url, colors, color_layout)')
    .eq('user_id', userId)
    .order('joined_at', { ascending: true })
    .limit(12)
  if (error) throw error
  return ((data ?? []) as unknown as { club: ClubBrief | null }[]).flatMap(r => (r.club ? [r.club] : []))
}

// ─── Updates feed: posts, likes, comments (#305) ──────────────────────────────
// RLS checks the caller is a member (comments, likes) or the owner (posts); triggers rate-limit them.

export async function setClubPostLike(postId: string, userId: string, liked: boolean): Promise<void> {
  const { error } = liked
    ? await supabase.from('club_post_likes').insert({ club_post_id: postId, user_id: userId })
    : await supabase.from('club_post_likes').delete().eq('club_post_id', postId).eq('user_id', userId)
  if (error) throw error
}

export async function addClubPostComment(postId: string, userId: string, body: string): Promise<void> {
  const { error } = await supabase.from('club_post_comments').insert({ club_post_id: postId, user_id: userId, body })
  if (error) throw error
}

export async function createClubPost(clubId: string, userId: string, body: string): Promise<void> {
  const { error } = await supabase.from('club_posts').insert({ club_id: clubId, created_by: userId, body })
  if (error) throw error
}

// ─── Polls (#175) ─────────────────────────────────────────────────────────────

/** Posts a poll (club owners) and returns its post id. */
export async function createClubPoll(input: CreatePollInput): Promise<string> {
  const { data, error } = await supabase.rpc('create_club_poll', {
    p_club_id: input.clubId,
    p_question: input.question.trim(),
    p_kind: input.kind,
    p_options: input.options,
    p_multi: input.multi,
    p_closes_at: input.closesAt ? input.closesAt.toISOString() : undefined,
    p_notify: input.notify,
  })
  if (error) throw error
  return data as string
}

/** Saves the viewer's picks on a poll (members). */
export async function voteClubPoll(postId: string, picks: string[]): Promise<void> {
  const { error } = await supabase.rpc('vote_club_poll', { p_post_id: postId, p_option_ids: picks })
  if (error) throw error
}
