import { useQuery } from '../../lib/query'
import { STALE } from '../../constants/cache'
import { fetchPollOption, pollKeys } from '../club/api'
import type { PollVoter } from '../../types'

/**
 * The poll option a new game answers (#673), and the members who picked it other than the host:
 * the host form's "Tell the N who picked <time>" row. Nothing is read without an option.
 */
export function usePollVoters(optionId: string | null, hostId: string | null): { label: string; voters: PollVoter[] } {
  const q = useQuery(optionId ? pollKeys.option(optionId) : null, () => fetchPollOption(optionId as string), { staleMs: STALE.detail })
  return { label: q.data?.label ?? '', voters: (q.data?.voters ?? []).filter(v => v.user_id !== hostId) }
}
