import { supabase } from './supabase'
import { getQueryData, setQueryData } from './query'
import { feedMonthKey, feedState } from '../hooks/feed/state'
import { chatGameKey } from '../hooks/chat/chatGameKey'
import type { ChatGameEvent, EventWithDetails } from '../types'

/**
 * The viewer's own place in a game, written and shown in one place (#642).
 *
 * The game page, a feed card and a chat card all join and leave. Each used to write
 * `event_attendees` itself and refresh only its own cache, so joining on the game page left the
 * chat card saying "Join game" for 30 s (and tapping it inserted a row that already existed).
 * Now every surface writes through `writeSelf` and shows the answer everywhere with `applySelf`.
 * `__tests__/attendanceWrites.test.ts` fails on a viewer insert or delete anywhere else.
 */

export type SelfWrite = 'join' | 'joinWaitlist' | 'request' | 'leave'
export type SelfStatus = 'attending' | 'waitlisted' | 'requested' | null

/** The status a saved row says, or null for no row (a left game, a denied request). */
export function selfStatusOf(row: { status?: string | null } | null | undefined): SelfStatus {
  if (!row) return null
  const s = row.status ?? 'attending'
  return s === 'attending' || s === 'waitlisted' || s === 'requested' ? s : null
}

/**
 * Writes the viewer's row and reads back what the server saved (`select`, `status` by default).
 * The database enforces capacity: a plain join that lost the last spot is saved as `waitlisted`,
 * so callers show the status they get back, never the one they asked for.
 */
export async function writeSelf<Row = { status: string | null }>(
  eventId: string,
  userId: string,
  write: SelfWrite,
  select = 'status',
): Promise<Row | null> {
  if (write === 'leave') {
    const { error } = await supabase.from('event_attendees').delete().eq('event_id', eventId).eq('user_id', userId)
    if (error) throw error
    return null
  }
  const status = write === 'joinWaitlist' ? 'waitlisted' : write === 'request' ? 'requested' : undefined
  const { data, error } = await supabase
    .from('event_attendees')
    .insert(status ? { event_id: eventId, user_id: userId, status } : { event_id: eventId, user_id: userId })
    .select(select)
    .single()
  if (error) throw error
  return data as unknown as Row
}

/** `event` as `userId` would see it with `status` (null = no row). Keeps the attending count in step. */
export function withMyAttendance(event: EventWithDetails, userId: string, status: SelfStatus): EventWithDetails {
  const rows = event.my_attendance ?? []
  const wasAttending = rows.some(a => a.user_id === userId && (a.status ?? 'attending') === 'attending')
  const count = Number(event.event_attendees_attending?.[0]?.count ?? 0)
  const nextCount = Math.max(0, count + (status === 'attending' ? 1 : 0) - (wasAttending ? 1 : 0))
  return {
    ...event,
    my_attendance: [...rows.filter(a => a.user_id !== userId), ...(status ? [{ user_id: userId, status }] : [])],
    event_attendees_attending: [{ count: nextCount }],
  }
}

/** A chat card's game as the viewer would see it with `status`. */
export function chatCardWith(game: ChatGameEvent, status: SelfStatus): ChatGameEvent {
  const was = game.my_status === 'attending'
  const now = status === 'attending'
  return { ...game, my_status: status, attending: Math.max(0, game.attending + (now ? 1 : 0) - (was ? 1 : 0)) }
}

/**
 * Shows the viewer's new status for `eventId` in every cache that holds the game: each feed
 * month (and so the "You're going" rail, which reads them) and the chat card. The game page keeps
 * its own roster row (it has the full profile), so it passes `{ page: false }`... it has nothing
 * else to update here. Returns a rollback that restores only this game's entries.
 */
export function applySelf(eventId: string, userId: string, status: SelfStatus): () => void {
  const undo: Array<() => void> = []
  for (const month of feedState.requestedMonths) {
    const key = feedMonthKey(month)
    const data = getQueryData<EventWithDetails[]>(key)
    const original = data?.find(e => e.id === eventId)
    if (!original) continue
    setQueryData<EventWithDetails[]>(key, prev => (prev ?? []).map(e => (e.id === eventId ? withMyAttendance(e, userId, status) : e)))
    undo.push(() => setQueryData<EventWithDetails[]>(key, prev => (prev ?? []).map(e => (e.id === eventId ? original : e))))
  }
  const cardKey = chatGameKey(eventId, userId)
  const card = getQueryData<ChatGameEvent | null>(cardKey)
  if (card) {
    setQueryData<ChatGameEvent | null>(cardKey, chatCardWith(card, status))
    undo.push(() => setQueryData<ChatGameEvent | null>(cardKey, card))
  }
  return () => { for (const u of undo.reverse()) u() }
}
