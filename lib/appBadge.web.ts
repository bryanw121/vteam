/** Web: browsers have no app icon badge here, and web pushes replace each other by tag. */
export async function syncAppBadge(_chatUnread: number, _inboxUnread: number | undefined): Promise<void> {}
export async function clearReadPushes(_read: { conversationId: string } | { notificationIds: ReadonlySet<string> | null }): Promise<void> {}
