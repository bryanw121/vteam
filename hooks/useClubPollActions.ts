import { useCallback } from 'react'
import { createClubPoll, voteClubPoll } from './club/api'
import { getQueryData, setQueryData, useMutation } from '../lib/query'
import { toast } from '../lib/toast'
import { useSession } from '../contexts/session'
import { clubPostsKey } from './useClub'
import { pollOf, withMyVotes } from '../utils/clubPoll'
import type { ClubPostsData, CreatePollInput } from '../types'

/** Club polls (#175): post a poll (club owners) and vote (members), through the RPCs. */
export function useClubPollActions(clubId: string) {
  const { userId } = useSession()

  const create = useMutation(
    (input: CreatePollInput) => createClubPoll(input),
    {
      // The composer is a sheet (a Modal: on native it covers toasts), so it shows the error itself.
      invalidates: userId ? [clubPostsKey(clubId, userId)] : [],
    },
  )

  const vote = useMutation(
    ({ postId, picks }: { postId: string; picks: string[] }) => voteClubPoll(postId, picks),
    {
      onMutate: ({ postId, picks }) => {
        if (!userId) return
        const key = clubPostsKey(clubId, userId)
        const before = getQueryData<ClubPostsData>(key)
        if (!before) return
        setQueryData<ClubPostsData>(key, {
          ...before,
          posts: before.posts.map(p => {
            const poll = p.id === postId ? pollOf(p) : null
            return poll ? { ...p, club_polls: withMyVotes(poll, userId, picks) } : p
          }),
        })
        return () => setQueryData<ClubPostsData>(key, before)
      },
      onError: e => { toast.error("Couldn't save your vote", e) },
      invalidates: userId ? [clubPostsKey(clubId, userId)] : [],
    },
  )

  const createMutate = create.mutate
  const voteMutate = vote.mutate
  return {
    createPoll: useCallback((input: CreatePollInput) => createMutate(input), [createMutate]),
    creating: create.isPending,
    vote: useCallback((postId: string, picks: string[]) => voteMutate({ postId, picks }), [voteMutate]),
  }
}
