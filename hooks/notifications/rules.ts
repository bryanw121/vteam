import type { Notification, Page } from '../../types'

/** Notifications' pure rules (refactor 6/12): no React, no Supabase. */

/** The pages with `ids` (or every row when `ids` is null) marked read at `now`, and how many were unread. */
export function markPageRead(
  page: Page<Notification> | undefined,
  ids: ReadonlySet<string> | null,
  now: string,
): { page: Page<Notification> | undefined; newlyRead: number } {
  if (!page) return { page, newlyRead: 0 }
  let newlyRead = 0
  const items = page.items.map(n => {
    if (n.read_at || (ids && !ids.has(n.id))) return n
    newlyRead++
    return { ...n, read_at: now }
  })
  return { page: newlyRead ? { ...page, items } : page, newlyRead }
}
