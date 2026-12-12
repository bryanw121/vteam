/**
 * Supabase calls for the host form (layers rule: only api modules import lib/supabase). New host
 * reads and writes land here; older ones in `app/(app)/host.tsx` move as they are touched.
 */
import { supabase } from '../../lib/supabase'
import type { PollOptionVoters } from '../../types'

/** A club poll option and who picked it (#673). Members can read votes. */
export async function fetchPollOptionVoters(optionId: string): Promise<PollOptionVoters | null> {
  const { data, error } = await supabase
    .from('club_poll_options')
    .select('id, label, starts_at, club_poll_votes (user_id, profiles (id, username, first_name, last_name, avatar_url))')
    .eq('id', optionId)
    .maybeSingle()
  if (error) throw error
  return (data as PollOptionVoters | null) ?? null
}

/**
 * Links a new game to the poll it answers. With the winning option and `notify`, that option's
 * voters hear at once (#673); returns how many were told (0 without an option).
 */
export async function linkPollEvent(postId: string, eventId: string, optionId: string | null, notify: boolean): Promise<number> {
  if (!optionId) {
    const { error } = await supabase.rpc('link_poll_event', { p_post_id: postId, p_event_id: eventId })
    if (error) throw error
    return 0
  }
  const { data, error } = await supabase.rpc('link_poll_event', { p_post_id: postId, p_event_id: eventId, p_option_id: optionId, p_notify_voters: notify })
  if (error) throw error
  return typeof data === 'number' ? data : 0
}
