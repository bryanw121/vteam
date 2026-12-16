/**
 * Notifications' Supabase calls (refactor 6/12, ideas/refactor-plan.md), modeled on
 * hooks/tournament/api.ts: explicit columns, typed results, a THROW on a Supabase `{ error }`.
 * The inbox, its unread count, marking read, and the push tokens of phones and browsers.
 *
 * Inbox rows come newest activity first (`last_activity_at`, which grouped rows bump, #194), a
 * page at a time with a cursor (utils/cursor), never a fixed cap. RLS returns only the viewer's
 * own rows.
 */
import { supabase } from '../../lib/supabase'
import { queryKey } from '../../lib/query'
import { afterCursorFilter, decodeCursor, pageOf } from '../../utils/cursor'
import type { Notification, Page, TablesInsert } from '../../types'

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

/** Marks rows read, one `mark_notification_read` per id, side by side (a row grouped on the device stands for several). */
export async function markNotificationsRead(ids: readonly string[]): Promise<void> {
  const results = await Promise.all(ids.map(nid => supabase.rpc('mark_notification_read', { p_notification_id: nid })))
  const rpcErr = results.find(r => r.error)?.error
  if (rpcErr) throw rpcErr
}

/** Marks the viewer's whole inbox read. */
export async function markAllNotificationsRead(): Promise<void> {
  const { error } = await supabase.rpc('mark_all_notifications_read')
  if (error) throw error
}

// ─── Push tokens (utils/pushNotifications, phones and web) ───────────────────

/** Saves a device's push token for a player; a token another account had moves to this one. */
export async function savePushToken(row: Pick<TablesInsert<'push_tokens'>, 'user_id' | 'token' | 'platform' | 'web_keys'>): Promise<void> {
  const { error } = await supabase
    .from('push_tokens')
    .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'token' })
  if (error) throw error
}

/** Forgets a device's push token, so it stops getting that account's pushes. */
export async function deletePushToken(token: string): Promise<void> {
  const { error } = await supabase.from('push_tokens').delete().eq('token', token)
  if (error) throw error
}
