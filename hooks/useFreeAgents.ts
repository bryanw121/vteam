import { invalidate, queryKey, useFocusRefetch, useMutation, useQuery } from '../lib/query'
import { useSession } from '../contexts/session'
import { STALE } from '../constants/cache'
import { toast } from '../lib/toast'
import { track } from '../lib/analytics'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import { countedProgramIds, freeAgentCountMap } from './programs/rules'
import { fetchFreeAgentCounts, fetchFreeAgents, removeFreeAgent, saveFreeAgent } from './programs/teams/api'
import type { FreeAgentDraft } from '../types'

const PREFIX = 'free-agents'

/**
 * How many players are looking, per program, in one call for a whole list (numbers only, so
 * guests get them too). Ids are sorted so the same list shares a cache entry.
 */
export function useFreeAgentCounts(programIds: string[]): Map<string, number> | null {
  const ids = countedProgramIds(programIds)
  const key = queryKey(PREFIX, 'counts', ids.join(','))
  const q = useQuery(key, () => fetchFreeAgentCounts(ids), { staleMs: STALE.programs, enabled: ids.length > 0 })
  if (!q.data) return null
  return freeAgentCountMap(q.data)
}

/** Who is looking for a team for one program (signed in; RLS hides expired and silenced rows). */
export function useFreeAgents(programId: string) {
  const { userId } = useSession()
  const key = queryKey(PREFIX, 'list', programId, userId)
  const q = useQuery(key, () => fetchFreeAgents(programId), { staleMs: STALE.programs, enabled: !!userId && !!programId })
  useFocusRefetch(userId ? key : null)
  return q
}

/** Put the viewer on a program's list, change their entry, or take them off. */
export function useFreeAgentActions(programId: string) {
  const { userId } = useSession()
  const save = useMutation<{ draft: FreeAgentDraft; id: string | null }, void>(
    async ({ draft, id }) => {
      if (!userId) throw new Error('Not signed in')
      await saveFreeAgent(programId, userId, draft, id)
    },
    {
      onSuccess: (_, { draft, id }) => {
        if (!id) track(ANALYTICS_EVENTS.freeAgentListed, { want: draft.want })
        toast.show({ message: id ? 'Saved' : "You're on the list", variant: 'success' })
      },
      onError: error => { toast.error("Couldn't save", error) },
      invalidates: [PREFIX],
    },
  )
  const remove = useMutation<string, void>(
    id => removeFreeAgent(id),
    {
      onSuccess: () => toast.show({ message: "You're off the list", variant: 'info' }),
      onError: error => { toast.error("Couldn't remove you", error) },
      invalidates: [PREFIX],
    },
  )
  return { save, remove, refresh: () => invalidate(PREFIX) }
}
