import { badgeCount, presentedToClear } from '../utils/appBadge'

/**
 * The app icon badge and the notifications left in Notification Center (Dec 8 2026: a chat push
 * set the badge to 1 and stayed on the lock screen after the message was read, because nothing
 * in the app ever cleared either). Native only; `appBadge.web.ts` does nothing.
 */
async function notifications() {
  try { return await import('expo-notifications') } catch { return null }
}

/** Sets the icon's number to what is unread; at zero also clears every delivered vteam push. */
export async function syncAppBadge(chatUnread: number, inboxUnread: number | undefined): Promise<void> {
  const N = await notifications()
  if (!N) return
  const count = badgeCount(chatUnread, inboxUnread)
  try {
    await N.setBadgeCountAsync(count)
    if (count === 0) await N.dismissAllNotificationsAsync()
  } catch { /* best effort: a missing native module or a denied permission */ }
}

/** Clears the pushes for what was just read: a conversation, or inbox rows (`null`: all of them). */
export async function clearReadPushes(read: { conversationId: string } | { notificationIds: ReadonlySet<string> | null }): Promise<void> {
  const N = await notifications()
  if (!N) return
  try {
    const ids = presentedToClear(await N.getPresentedNotificationsAsync(), read)
    await Promise.all(ids.map(id => N.dismissNotificationAsync(id)))
  } catch { /* best effort */ }
}
