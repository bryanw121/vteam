/**
 * The winning option of the club poll a new game answers (#673): its label and who picked it, so the
 * host form can offer "Tell the 6 who picked Sat · 4:00 PM" with their avatars. Only the host form
 * opened from a poll asks.
 */
import { queryKey, useQuery } from '../../lib/query'
import { STALE } from '../../constants'
import { fetchPollOptionVoters } from './api'
import type { PollOptionVoters } from '../../types'

export function usePollVoters(optionId: string | null, hostId: string | null) {
  const q = useQuery<PollOptionVoters | null>(
    optionId ? queryKey('pollVoters', optionId) : null,
    () => fetchPollOptionVoters(optionId as string),
    { staleMs: STALE.detail, enabled: !!optionId },
  )
  const option = q.data ?? null
  const voters = option ? option.club_poll_votes.filter(v => v.user_id !== hostId) : []
  return { option, voters }
}
