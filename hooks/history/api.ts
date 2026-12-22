import { supabase } from '../../lib/supabase'
import { EVENT_CARD_LIST_SELECT_MINIMAL } from '../../constants'
import { afterCursorFilter, decodeCursor, pageOf } from '../../utils/cursor'
import type { EventWithDetails, Page, PastEventsKind } from '../../types'

// Its own module, apart from hooks/profile/api.ts: that one is in every first visit's scripts, and
// the paging code it needs is only for Settings → History and → Hosting (refactor 5/12).

/** Past lists load 20 at a time (cursor pages: newest first, then by id). */
export const HISTORY_PAGE = 20

/** One page of the viewer's past events attended or hosted, newest first (#185, paged Dec 2 2026). */
export async function fetchEventHistoryPage(kind: PastEventsKind, userId: string, cursor: string | null): Promise<Page<EventWithDetails>> {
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
  query = query.is('cancelled_at', null)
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
