import {
  EVENT_CARD_LIST_SELECT,
  EVENT_CARD_MY_ATTENDANCE_SELECT,
  EVENT_CARD_MY_ATTENDANCE_SELECT_ATTENDING_ONLY,
  EXTERNAL_SESSION_SELECT,
} from '../../constants'
import { readStoredSession, supabase } from '../../lib/supabase'
import { TOURNAMENT_FEED_SELECT } from '../../constants/selects'
import { getSessionUser } from '../../lib/sessionUser'
import { previewsFromRows, withEventCardPreviews } from './rules'
import type { EventCardPreviews, EventWithDetails, ExternalSession, FeedSpanAnswer, WaitlistRow } from '../../types'

/**
 * The Events feed's Supabase calls (refactor 8/12, ideas/refactor-plan.md), modeled on
 * hooks/tournament/api.ts: explicit columns, typed results, a THROW on a Supabase `{ error }`,
 * except where a failure only leaves something out (said on each).
 */

// ─── The feed's games, tournaments and outside sessions ───────────────────────

/** Who the app will ask as: the stored session's user, else a guest (null). Read at once, no request. */
export function storedViewerId(): string | null {
  try { return readStoredSession()?.user?.id ?? null } catch { return null }
}

/**
 * The whole span in one `get_feed_span` call. Gives back the error instead of throwing it: what it
 * says decides between failing and the separate queries below (hooks/feed/fetch.ts).
 */
export async function requestFeedSpan(rangeStart: string, rangeEnd: string, externalSince: string): Promise<FeedSpanAnswer> {
  const { data, error } = await supabase.rpc('get_feed_span', {
    p_start: rangeStart,
    p_end: rangeEnd,
    p_external_updated_since: externalSince,
  })
  return { data, error }
}

/** Previous path, kept as the fallback: one range query per table, previews fetched afterwards. */
export async function fetchFeedSpanQueries(
  rangeStart: string,
  rangeEnd: string,
  externalSince: string,
): Promise<{ events: EventWithDetails[]; tournaments: unknown[] | null; external: ExternalSession[] | null }> {
  const user = await getSessionUser()

  const buildEventsQuery = (mySelect: string | null) => {
    let q = supabase
      .from('events')
      .select(mySelect ? `${EVENT_CARD_LIST_SELECT}, ${mySelect}` : EVENT_CARD_LIST_SELECT)
      .gte('event_date', rangeStart)
      .lt('event_date', rangeEnd)
      .is('cancelled_at', null)
      .order('event_date', { ascending: true })
    if (user) q = q.eq('my_attendance.user_id', user.id)
    return q
  }

  /**
   * The `my_attendance` embed reads the base `event_attendees` table so the
   * row carries `status`. Migration files lag the live schema here, so if
   * PostgREST rejects that shape, fall back to the attending-only view: the
   * rail loses its waitlisted/pending states but the feed still renders.
   * Failing closed would blank the Events tab for every user.
   */
  const runEventsQuery = async () => {
    const first = await buildEventsQuery(user ? EVENT_CARD_MY_ATTENDANCE_SELECT : null)
    if (!first.error || !user) return first
    console.warn('[useMonthEvents] my_attendance embed rejected, retrying attending-only:', first.error.message)
    return buildEventsQuery(EVENT_CARD_MY_ATTENDANCE_SELECT_ATTENDING_ONLY)
  }

  const [eventsRes, tournamentsRes, externalRes] = await Promise.all([
    runEventsQuery(),
    supabase
      .from('tournaments')
      .select(TOURNAMENT_FEED_SELECT)
      .gte('start_date', rangeStart)
      .lt('start_date', rangeEnd)
      .neq('status', 'draft')
      .neq('status', 'cancelled'),
    // Sessions at other venues (Schelagg). A failure here only
    // drops those cards; the club's own events still render.
    supabase
      .from('external_sessions')
      .select(EXTERNAL_SESSION_SELECT)
      .gte('starts_at', rangeStart)
      .lt('starts_at', rangeEnd)
      .eq('canceled', false)
      .gte('updated_at', externalSince)
      .order('starts_at', { ascending: true }),
  ])

  // The club's own events are the feed: without them, surface the error (the
  // query layer keeps any previous data on screen). The other two are extras.
  if (eventsRes.error) throw eventsRes.error
  if (tournamentsRes.error) console.warn('[useMonthEvents] tournaments:', tournamentsRes.error.message)
  if (externalRes.error) console.warn('[useMonthEvents] external_sessions:', externalRes.error.message)

  return {
    // Runtime-chosen select string: PostgREST inference cannot parse it, hence the double cast.
    events: (eventsRes.data ?? []) as unknown as EventWithDetails[],
    tournaments: tournamentsRes.data as unknown[] | null,
    external: externalRes.data as ExternalSession[] | null,
  }
}

// ─── Faces on game cards ──────────────────────────────────────────────────────

/**
 * Up to 3 attendee avatar previews per event via RPC (avoids unbounded
 * `event_attendees_attending → profiles` embeds on list queries).
 * Returns an empty map on error — previews are decoration, never block a list.
 */
export async function fetchEventCardPreviews(eventIds: string[]): Promise<EventCardPreviews> {
  if (eventIds.length === 0) return new Map()

  const { data, error } = await supabase.rpc('get_event_card_attendee_previews', {
    p_event_ids: eventIds,
  })
  if (error) {
    console.error('[fetchEventCardPreviews]', error.message)
    return new Map()
  }
  return previewsFromRows(data ?? [])
}

/** Fetch + attach in one step, for screens that render after both are ready. */
export async function attachEventCardPreviews(
  events: EventWithDetails[],
): Promise<EventWithDetails[]> {
  const previews = await fetchEventCardPreviews(events.filter(e => !e._isTournament).map(e => e.id))
  return withEventCardPreviews(events, previews)
}

// ─── The viewer's games ───────────────────────────────────────────────────────

/** Everyone waiting for these games, oldest first (hooks/useMyUpcomingEvents counts the viewer's place). */
export async function fetchWaitlistRows(eventIds: string[]): Promise<WaitlistRow[]> {
  const { data, error } = await supabase
    .from('event_attendees')
    .select('event_id, user_id, joined_at')
    .in('event_id', eventIds)
    .eq('status', 'waitlisted')
    .order('joined_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as WaitlistRow[]
}
