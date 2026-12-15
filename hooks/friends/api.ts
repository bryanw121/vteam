import { supabase } from '../../lib/supabase'
import { PROFILE_BRIEF } from '../../constants/selects'
import { splitRequests } from './rules'
import type { Friend, FriendAction, FriendGoing, FriendRequestRow, FriendsData, PlayedWithRow } from '../../types'

/**
 * Friends Supabase calls (refactor 5/12), modeled on hooks/tournament/api.ts: typed results, and a
 * THROW on a Supabase `{ error }`. Clients only read these tables; every change is an RPC (#15).
 */

const FRIENDSHIP_SELECT = `friend_id, is_best_friend, created_at, profile:profiles!friendships_friend_id_fkey (${PROFILE_BRIEF})`
const REQUEST_SELECT =
  `id, requester_id, addressee_id, created_at, requester:profiles!friend_requests_requester_id_fkey (${PROFILE_BRIEF}), addressee:profiles!friend_requests_addressee_id_fkey (${PROFILE_BRIEF})`

/** My friends, and the pending requests I sent or received. */
export async function fetchFriends(userId: string): Promise<FriendsData> {
  // RLS returns only my own friendship rows and pending requests I'm part of.
  const [friendsRes, requestsRes] = await Promise.all([
    supabase.from('friendships').select(FRIENDSHIP_SELECT).eq('user_id', userId),
    supabase.from('friend_requests').select(REQUEST_SELECT).eq('status', 'pending'),
  ])
  if (friendsRes.error) throw friendsRes.error
  if (requestsRes.error) throw requestsRes.error
  return {
    friends: (friendsRes.data ?? []) as unknown as Friend[],
    ...splitRequests((requestsRes.data ?? []) as unknown as FriendRequestRow[], userId),
  }
}

/** Runs one friend action through its SECURITY DEFINER RPC. */
export async function runFriendAction(action: FriendAction): Promise<unknown> {
  const call = () => {
    switch (action.kind) {
      case 'send': return supabase.rpc('send_friend_request', { p_user_id: action.userId })
      case 'cancel': return supabase.rpc('cancel_friend_request', { p_user_id: action.userId })
      case 'respond': return supabase.rpc('respond_friend_request', { p_request_id: action.requestId, p_accept: action.accept })
      case 'remove': return supabase.rpc('remove_friend', { p_user_id: action.userId })
      case 'best': return supabase.rpc('set_best_friend', { p_user_id: action.userId, p_best: action.best })
    }
  }
  const { data, error } = await call()
  if (error) throw error
  return data
}

/** People the viewer played with (#442): one finished game's players, or the last 90 days. */
export async function fetchPlayedWith(eventId?: string): Promise<PlayedWithRow[]> {
  const { data, error } = await supabase.rpc('get_played_with' as never, (eventId ? { p_event_id: eventId, p_limit: 20 } : { p_days: 90, p_limit: 8 }) as never) // until types/database.ts is regenerated (#553)
  if (error) throw error
  return ((data ?? []) as Omit<PlayedWithRow, 'id'>[]).map(r => ({ ...r, id: r.user_id }))
}

/** PostgREST "function not found": the friends migration isn't applied yet. */
const MISSING_FUNCTION = 'PGRST202'

/** Which of my friends are going to each of these games, one row per friend and game (at most 500 ids). */
export async function fetchFriendsGoing(eventIds: string[]): Promise<FriendGoing[]> {
  const { data, error } = await supabase.rpc('get_friends_going', { p_event_ids: eventIds })
  if (error) {
    if (error.code === MISSING_FUNCTION) return []
    throw error
  }
  return (data ?? []) as FriendGoing[]
}
