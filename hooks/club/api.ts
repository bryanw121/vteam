import { supabase } from '../../lib/supabase'
import { queryKey } from '../../lib/query'
import type { PollOptionWithVoters, PollVoter } from '../../types'

/**
 * Every Supabase call for club polls' games (#673), modeled on hooks/tournament/api.ts: explicit
 * columns, typed results, and a THROW on a Supabase `{ error }`. More club calls move here in
 * refactor row 4 (ideas/refactor-plan.md).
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
