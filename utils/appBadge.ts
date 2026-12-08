/** Pure rules for the app icon's badge and the notifications left on the lock screen (Dec 8 2026). */

/** The number on the app icon: unread chats plus unread inbox rows, never negative. */
export function badgeCount(chatUnread: number, inboxUnread: number | undefined): number {
  const n = Math.max(0, Math.floor(chatUnread || 0)) + Math.max(0, Math.floor(inboxUnread || 0))
  return Number.isFinite(n) ? n : 0
}

type Presented = { request: { identifier: string; content: { data?: Record<string, unknown> | null } } }

/**
 * Which delivered notifications to clear once something is read: the chat's pushes when a
 * conversation is read, the inbox row's pushes when rows are read (`null` ids: every inbox push).
 */
export function presentedToClear(
  presented: Presented[],
  read: { conversationId: string } | { notificationIds: ReadonlySet<string> | null },
): string[] {
  return presented
    .filter(p => {
      const data = p.request.content.data ?? {}
      if ('conversationId' in read) return data.conversation_id === read.conversationId && !data.notification_id
      if (typeof data.notification_id !== 'string') return false
      return read.notificationIds === null || read.notificationIds.has(data.notification_id)
    })
    .map(p => p.request.identifier)
}
