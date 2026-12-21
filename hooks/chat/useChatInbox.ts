import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'expo-router'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { track } from '../../lib/analytics'
import { toast } from '../../lib/toast'
import { byNewestMessage, byUnreadThenNewest, isVisibleChat } from '../../utils/chatUtils'
import { routes } from '../../utils/routes'
import { markAllConversationsRead, useConversations } from '../useConversations'
import { useOpenDm } from '../useOpenDm'
import { useSilencedUsers } from '../useSilencedUsers'
import type { ChatInboxModel, ConversationRow } from '../../types'

type Options = {
  myId: string
  /** False while the tab is mounted but another one is showing: read the cache, fetch nothing. */
  active?: boolean
  /** Wide web: the list sits beside the open chat. */
  pane?: boolean
  openId?: string | null
}

/** What the chat list (`ChatInbox`) shows and does, as the phone tab and as wide web's left column. */
export function useChatInbox({ myId, active = true, pane = false, openId = null }: Options): ChatInboxModel {
  const router = useRouter()
  const { conversations, hasData, loading, error, refetch, clearUnread } = useConversations(active)
  const { silencedUserIds, silenceUser } = useSilencedUsers()

  // Beside the open chat a row must not jump away when opening it marks it read, so: newest first.
  const visible = useMemo(
    () => conversations.filter(row => isVisibleChat(row, silencedUserIds)).sort(pane ? byNewestMessage : byUnreadThenNewest),
    [conversations, silencedUserIds, pane],
  )

  // Beside an open chat, another chat takes its place: one room mounted at a time, and the
  // browser's Back leaves Chat instead of walking through every chat looked at.
  const show = useCallback((id: string) => {
    if (pane) router.replace(routes.conversation(id))
    else router.push(routes.conversation(id))
  }, [pane, router])
  const { openDm } = useOpenDm(show)
  const openConversation = useCallback((row: ConversationRow) => {
    if (row.conversation_id === openId) return
    clearUnread(row.conversation_id)
    show(row.conversation_id)
  }, [openId, clearUnread, show])

  const [refreshing, setRefreshing] = useState(false)
  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await refetch()
    } finally {
      setRefreshing(false)
    }
  }, [refetch])

  // "Mark all read": only there while something is unread, gone once it's tapped.
  const unreadChats = useMemo(() => visible.filter(r => (r.unread_count ?? 0) > 0).length, [visible])
  const [markingAll, setMarkingAll] = useState(false)
  const markAllRead = useCallback(async () => {
    if (markingAll) return
    setMarkingAll(true)
    try {
      const marked = await markAllConversationsRead(myId)
      track(ANALYTICS_EVENTS.chatReadAll, { chats: marked })
    } catch (e) {
      toast.error("Couldn't mark your chats read", e, { label: 'Retry', onPress: () => void markAllRead() })
    } finally {
      setMarkingAll(false)
    }
  }, [markingAll, myId])

  return {
    conversations: visible, anyHidden: conversations.length > visible.length, hasData, loading, error: !!error,
    refreshing, refresh, unreadChats, markingAll, markAllRead, openConversation, openDm, silencedUserIds, silenceUser,
  }
}
