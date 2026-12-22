import { useCallback, useMemo } from 'react'
import { getQueryData, queryKey, setQueryData, useMutation, useQuery } from '../lib/query'
import { useRealtimeChannel } from '../lib/realtime'
import { STALE } from '../constants/cache'
import { NETWORK_ERROR_MESSAGE } from '../constants/copy'
import { useSession } from '../contexts/session'
import { chatAlert, chatTopics, userBindings } from '../utils/chatUtils'
import { deleteSilence, fetchSilences, insertSilence } from './chat/api'
import { scheduleInvalidate } from './useConversations'
import type { ChatSilenceWithProfile } from '../types'

/** One query per user, shared by the Chat list, rooms, profiles, Settings → Silenced and the tab badge. */
export function silencesKey(userId: string): string {
  return queryKey('chatSilences', userId)
}

const EMPTY: ChatSilenceWithProfile[] = []

/**
 * Silences query + realtime on the user's own private topic, the channel their chats already use
 * (#731), so any number of mounted screens (chat list, room, a profile) add no subscription; a change refetches once (debounced), not once per screen.
 */
export function useSilencedUserIds(enabled = true) {
  const { userId } = useSession()
  const key = userId ? silencesKey(userId) : null
  const query = useQuery(key, () => fetchSilences(userId!), { staleMs: STALE.profile, enabled: enabled && !!userId })

  const onChange = useCallback(() => {
    if (key) scheduleInvalidate(key)
  }, [key])
  useRealtimeChannel(
    userId ? chatTopics.user(userId) : null,
    userBindings({ onSilenceChange: onChange }),
    { enabled: enabled && !!userId, onReconnect: onChange },
  )

  const entries = query.data ?? EMPTY
  const silencedUserIds = useMemo(() => new Set(entries.map(e => e.silenced_user_id)), [entries])
  return { key, userId, entries, silencedUserIds, query }
}

export function useSilencedUsers() {
  const { key, userId, entries, silencedUserIds, query } = useSilencedUserIds()

  const silence = useMutation(
    async (silencedUserId: string) => {
      if (!userId) throw new Error('Sign in to continue.')
      await insertSilence(userId, silencedUserId)
    },
    {
      onMutate: silencedUserId => {
        if (!key) return
        const prev = getQueryData<ChatSilenceWithProfile[]>(key) ?? []
        if (prev.some(e => e.silenced_user_id === silencedUserId)) return
        setQueryData<ChatSilenceWithProfile[]>(key, [
          { silenced_user_id: silencedUserId, created_at: new Date().toISOString(), profiles: null },
          ...prev,
        ])
        return () => setQueryData(key, prev)
      },
      onError: () => chatAlert("Couldn't block", NETWORK_ERROR_MESSAGE),
      invalidates: key ? [key] : [],
    },
  )

  const unsilence = useMutation(
    async (silencedUserId: string) => {
      if (!userId) throw new Error('Sign in to continue.')
      await deleteSilence(userId, silencedUserId)
    },
    {
      onMutate: silencedUserId => {
        if (!key) return
        const prev = getQueryData<ChatSilenceWithProfile[]>(key) ?? []
        setQueryData<ChatSilenceWithProfile[]>(key, prev.filter(e => e.silenced_user_id !== silencedUserId))
        return () => setQueryData(key, prev)
      },
      onError: () => chatAlert("Couldn't unblock", NETWORK_ERROR_MESSAGE),
      invalidates: key ? [key] : [],
    },
  )

  const silenceMutate = silence.mutate
  const unsilenceMutate = unsilence.mutate
  const refetch = query.refetch

  const silenceUser = useCallback(async (silencedUserId: string) => {
    if (!userId || userId === silencedUserId) return
    await silenceMutate(silencedUserId)
  }, [userId, silenceMutate])

  const unsilenceUser = useCallback(async (silencedUserId: string) => {
    if (!userId) return
    await unsilenceMutate(silencedUserId)
  }, [userId, unsilenceMutate])

  const refresh = useCallback(async () => {
    await refetch({ force: true })
  }, [refetch])

  return {
    entries,
    silencedUserIds,
    loading: !!userId && query.isLoading,
    /** Not read yet and the read failed: "none" would be a guess. */
    failed: !!query.error && query.data === undefined,
    refresh,
    silenceUser,
    unsilenceUser,
  }
}
