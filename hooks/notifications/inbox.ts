/**
 * The inbox's reads and the pure cache updates around them (Dec 3 2026: the inbox moved onto
 * lib/query). Rows come newest activity first (`last_activity_at`, which grouped rows bump,
 * #194), a page at a time with a cursor (utils/cursor), never a fixed cap. RLS returns only
 * the viewer's own rows.
 */
import { supabase } from '../../lib/supabase'
import { queryKey } from '../../lib/query'
import { afterCursorFilter, decodeCursor, pageOf } from '../../utils/cursor'
import type { Notification, Page } from '../../types'

/** Rows per page. */
export const INBOX_PAGE = 20

export const NOTIFICATION_SELECT = 'id, user_id, notification_type, title, body, data, read_at, created_at, last_activity_at'

/** The viewer's inbox pages (every page in one entry, `usePagedQuery`); null for guests. */
export function inboxKey(userId: string | null): string | null {
  return userId ? queryKey('notifications', 'list', userId) : null
}

/** The viewer's unread count, shared by the bell, the inbox and the popup; null for guests. */
export function unreadKey(userId: string | null): string | null {
  return userId ? queryKey('notifications', 'unread', userId) : null
}

/** One page of the viewer's notifications after `cursor` (null: the newest). */
export async function fetchInboxPage(cursor: string | null): Promise<Page<Notification>> {
  let query = supabase.from('notifications').select(NOTIFICATION_SELECT)
  const after = decodeCursor(cursor)
  if (after) query = query.or(afterCursorFilter('last_activity_at', after, 'desc'))
  const { data, error } = await query
    .order('last_activity_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(INBOX_PAGE + 1)
  if (error) throw error
  const rows = (data ?? []) as Notification[]
  return pageOf(rows, INBOX_PAGE, n => ({ k: n.last_activity_at ?? n.created_at, id: n.id }))
}

/** How many of the viewer's notifications are unread (a count, no rows). */
export async function fetchUnreadCount(): Promise<number> {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null)
  if (error) throw error
  return count ?? 0
}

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
