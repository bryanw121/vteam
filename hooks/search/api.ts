import { supabase } from '../../lib/supabase'
import { EVENT_CARD_LIST_SELECT, EVENT_CARD_MY_ATTENDANCE_SELECT } from '../../constants/events'
import { searchMembers } from '../../lib/memberSearch'
import { attachEventCardPreviews } from '../feed/api'
import { orderByIds, parseSearchFeed } from '../../utils/search'
import type { EventWithDetails, MemberSearchResult, SearchResults, SearchScope } from '../../types'

/** Search's Supabase calls, modeled on hooks/tournament/api.ts: typed results, a THROW on a Supabase `{ error }`. */

/** Players asked for per search; the screen shows three, then all of these. */
const PLAYERS_MAX = 20

/**
 * Everything the server finds for `q`: games, outside sessions, hosts and clubs (`search_feed`,
 * SECURITY INVOKER, so RLS decides what a guest sees) and, signed in, players by name
 * (`search_members`, at most 120 a minute). They are read side by side and shown together, so nothing
 * moves when the second arrives. A refused player search (too many) leaves the rest standing.
 */
export async function fetchSearch(q: string, scope: SearchScope, region: string, userId: string | null): Promise<SearchResults> {
  const findsPlayers = !!userId && scope === 'upcoming'
  const [feed, players] = await Promise.all([
    supabase.rpc('search_feed', { q, scope, region }),
    findsPlayers
      ? searchMembers(q, { limit: PLAYERS_MAX, exclude: [userId] }).catch((e): MemberSearchResult[] => { console.warn('[search] players', (e as Error)?.message); return [] })
      : Promise.resolve<MemberSearchResult[]>([]),
  ])
  if (feed.error) throw feed.error
  const found = parseSearchFeed(feed.data)
  let events: EventWithDetails[] = []
  if (found.events.length) {
    let query = supabase
      .from('events')
      .select(userId ? `${EVENT_CARD_LIST_SELECT}, ${EVENT_CARD_MY_ATTENDANCE_SELECT}` : EVENT_CARD_LIST_SELECT)
      .in('id', found.events)
      .is('cancelled_at', null)
    if (userId) query = query.eq('my_attendance.user_id', userId)
    const res = await query
    if (res.error) throw res.error
    // The select is chosen at runtime (with/without my_attendance), so PostgREST inference gives up.
    events = await attachEventCardPreviews(orderByIds((res.data ?? []) as unknown as EventWithDetails[], found.events))
  }
  return { events, external: found.external, hosts: found.hosts, clubs: found.clubs, players }
}
