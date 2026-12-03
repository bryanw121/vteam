import { supabase } from '../lib/supabase'
import { STALE } from '../constants/cache'
import { EVENT_CARD_LIST_SELECT_MINIMAL } from '../constants'
import { useSession } from '../contexts/session'
import { usePagedQuery } from './usePagedQuery'
import { afterCursorFilter, decodeCursor, pageOf } from '../utils/cursor'
import type { EventHistoryKind, EventWithDetails, Page } from '../types'

/** Past lists load 20 at a time (cursor pages: newest first, then by id). */
export const HISTORY_PAGE = 20

export { eventHistoryKey, fetchUpcomingHosted, useUpcomingHosted } from './useUpcomingHosted'
import { eventHistoryKey } from './useUpcomingHosted'

type PastKind = Exclude<EventHistoryKind, 'hosted-upcoming'>

/** One page of the viewer's past events attended or hosted, newest first (#185, paged Dec 2 2026). */
export async function fetchEventHistoryPage(kind: PastKind, userId: string, cursor: string | null): Promise<Page<EventWithDetails>> {
  const now = new Date().toISOString()
  let query = kind === 'attended'
    ? supabase
      .from('events')
      .select(`${EVENT_CARD_LIST_SELECT_MINIMAL}, event_attendees!inner(user_id, status)`)
      .eq('event_attendees.user_id', userId)
      .eq('event_attendees.status', 'attending')
      .lt('event_date', now)
    : supabase
      .from('events')
      .select(EVENT_CARD_LIST_SELECT_MINIMAL)
      .eq('created_by', userId)
      .lt('event_date', now)
  const after = decodeCursor(cursor)
  if (after) query = query.or(afterCursorFilter('event_date', after, 'desc'))
  const { data, error } = await query
    .order('event_date', { ascending: false })
    .order('id', { ascending: false })
    .limit(HISTORY_PAGE + 1)
  if (error) throw error
  const rows = (data ?? []) as EventWithDetails[]
  return pageOf(rows, HISTORY_PAGE, e => ({ k: e.event_date, id: e.id }))
}

/** Past attended or hosted games, a page at a time; idle for guests or when `enabled` is false. */
export function useEventHistory(kind: PastKind, opts?: { enabled?: boolean }) {
  const { userId } = useSession()
  return usePagedQuery(
    eventHistoryKey(kind, userId),
    cursor => fetchEventHistoryPage(kind, userId as string, cursor),
    e => e.id,
    { staleMs: STALE.feed, enabled: !!userId && (opts?.enabled ?? true) },
  )
}
