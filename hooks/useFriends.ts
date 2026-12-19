import { useCallback, useRef } from 'react'
import { getQueryData, queryKey, setQueryData, useMutation, useQuery } from '../lib/query'
import { STALE } from '../constants/cache'
import { useSession } from '../contexts/session'
import { fetchFriends, runFriendAction } from './friends/api'
import { applyFriendAction } from './friends/rules'
import type { FriendAction, FriendsData } from '../types'

/** Prefix of every friends cache entry (user-scoped: see useCacheUserScope). */
export const FRIENDS_PREFIX = 'friends'

export function friendsKey(userId: string): string {
  return queryKey(FRIENDS_PREFIX, 'list', userId)
}

const EMPTY: FriendsData = { friends: [], incoming: [], outgoing: [] }

/**
 * My friends and pending friend requests (#15). Signed-out viewers get the
 * empty set and no request is made: guests see no friend data.
 */
export function useFriends() {
  const { userId } = useSession()
  const key = userId ? friendsKey(userId) : null
  const query = useQuery<FriendsData>(key, () => fetchFriends(userId as string), { staleMs: STALE.friends })
  return { ...query, data: query.data ?? EMPTY, hasData: query.data !== undefined, key }
}

/**
 * Friend actions, optimistic on the friends cache. Each goes through a
 * SECURITY DEFINER RPC (clients can't write the tables). `run` resolves to the
 * error after rolling back; `friendErrorMessage` (utils/friends) turns it into copy.
 */
export function useFriendActions() {
  const { userId } = useSession()
  const lastError = useRef<Error | null>(null)
  const mutation = useMutation<FriendAction, unknown>(runFriendAction, {
    onMutate: action => {
      lastError.current = null
      if (!userId) return
      const key = friendsKey(userId)
      const previous = getQueryData<FriendsData>(key)
      if (!previous) return
      setQueryData<FriendsData>(key, applyFriendAction(previous, action, userId))
      return () => setQueryData<FriendsData>(key, previous)
    },
    onError: error => { lastError.current = error },
    invalidates: [FRIENDS_PREFIX],
  })
  const { mutate } = mutation
  /** Runs the action. Resolves to the error (already rolled back) or null. */
  const run = useCallback(async (action: FriendAction): Promise<Error | null> => {
    await mutate(action)
    return lastError.current
  }, [mutate])
  return { run, isPending: mutation.isPending }
}
