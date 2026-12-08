import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useChatUnread } from '../hooks/useChatUnread'
import { useSession } from '../contexts/session'
import { useQuery } from '../lib/query'
import { STALE } from '../constants'
import { fetchUnreadCount, unreadKey } from '../hooks/notifications/inbox'
import { syncAppBadge } from '../lib/appBadge'

/**
 * Keeps the app icon's number equal to unread chats plus unread inbox rows, and clears delivered
 * pushes once nothing is unread (Dec 8 2026). Runs on every change and when the app comes back.
 */
export function AppBadgeSync() {
  const { userId } = useSession()
  const chat = useChatUnread()
  const { data: inbox } = useQuery<number>(unreadKey(userId), fetchUnreadCount, { staleMs: STALE.notifications, enabled: !!userId })
  // Signed out: nothing is unread for this phone.
  const chatN = userId ? chat : 0
  const inboxN = userId ? inbox : 0
  const known = !userId || inbox !== undefined

  useEffect(() => {
    if (known) void syncAppBadge(chatN, inboxN)
  }, [known, chatN, inboxN])

  useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s === 'active' && known) void syncAppBadge(chatN, inboxN) })
    return () => sub.remove()
  }, [known, chatN, inboxN])

  return null
}
