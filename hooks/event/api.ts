import { supabase } from '../../lib/supabase'
import { getQueryData } from '../../lib/query'
import {
  COHOST_SELECT,
  COMMENT_SELECT,
  EVENT_DETAIL_SELECT,
  GUEST_SELECT,
  GUEST_PUBLIC_SELECT,
  PROFILE_BRIEF,
} from '../../constants'
import { toAnonymousGuest } from '../../utils/guests'
import type {
  EventCohostWithProfile,
  EventCommentWithAuthor,
  EventCommentsPage,
  EventGuest,
  EventWithDetails,
  ProfileBrief,
} from '../../types'
import { eventKeys } from './keys'
import { COMMENTS_PAGE, keepLoadedOlder, mergeComments, missingParentIds, pageFromNewestFirst } from '../../utils/commentPages'

/**
 * The event page's reads, and the viewer's own row (`writeSelf`, shared with feed and chat cards).
 * They throw on a Supabase error so lib/query records it. Apart from the
 * page's hook on purpose: a feed card starts them before the tap completes (prefetch.ts), so they
 * are in the web's first load, and the hook with everything it needs is not (#556).
 */

export async function fetchEventDetail(id: string): Promise<EventWithDetails | null> {
  const { data, error } = await supabase.from('events').select(EVENT_DETAIL_SELECT).eq('id', id).maybeSingle()
  if (error) throw error
  return (data ?? null) as EventWithDetails | null
}

/**
 * +1 guests. Signed-out visitors can't read guests' names (event_guests RLS is
 * authenticated-only), so they read the name-free `event_guests_attending`
 * view instead: headcount and teams still add up, and each +1 shows as "Guest".
 */
export async function fetchEventGuests(id: string, signedIn: boolean): Promise<EventGuest[]> {
  if (!signedIn) {
    const { data, error } = await supabase
      .from('event_guests_attending')
      .select(GUEST_PUBLIC_SELECT)
      .eq('event_id', id)
      .order('joined_at', { ascending: true })
    if (error) throw error
    return (data ?? []).map(toAnonymousGuest)
  }
  const { data, error } = await supabase
    .from('event_guests')
    .select(GUEST_SELECT)
    .eq('event_id', id)
    .order('joined_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as EventGuest[]
}

export async function fetchEventCohosts(id: string): Promise<EventCohostWithProfile[]> {
  const { data, error } = await supabase
    .from('event_cohosts')
    .select(COHOST_SELECT)
    .eq('event_id', id)
    .order('added_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as EventCohostWithProfile[]
}

/** Newest comments fetched per page; older ones load on "Load earlier". */
export const EVENT_COMMENTS_PAGE = COMMENTS_PAGE

/**
 * One page of comments, newest first from the server, returned oldest first.
 * Asks for one extra row to learn whether older ones exist. A reply whose
 * parent is older than the page would be invisible (the thread renders under
 * its root), so missing parents are fetched in one `IN` query — only when a
 * page has such replies.
 */
export async function fetchEventCommentsPage(id: string, before?: string): Promise<EventCommentsPage> {
  let query = supabase
    .from('event_comments')
    .select(COMMENT_SELECT)
    .eq('event_id', id)
    .order('created_at', { ascending: false })
    .limit(COMMENTS_PAGE + 1)
  if (before) query = query.lt('created_at', before)
  const { data, error } = await query
  if (error) throw error
  const page = pageFromNewestFirst((data ?? []) as EventCommentWithAuthor[])

  const missing = missingParentIds(page.rows)
  if (missing.length === 0) return page
  const res = await supabase.from('event_comments').select(COMMENT_SELECT).in('id', missing)
  if (res.error) throw res.error
  return { ...page, rows: mergeComments((res.data ?? []) as EventCommentWithAuthor[], page.rows) }
}

/**
 * The newest page, merged into what is cached: a refetch (focus, pull to
 * refresh, `/host` edit) must not drop older pages the viewer already loaded.
 */
export async function fetchEventComments(id: string): Promise<EventCommentsPage> {
  const latest = await fetchEventCommentsPage(id)
  return keepLoadedOlder(getQueryData<EventCommentsPage>(eventKeys.comments(id)), latest)
}

/** Same key and shape (`ProfileBrief`) chat caches sender profiles under. */
export async function fetchViewerProfile(userId: string): Promise<ProfileBrief | null> {
  const { data, error } = await supabase.from('profiles').select(PROFILE_BRIEF).eq('id', userId).maybeSingle()
  if (error) throw error
  return (data ?? null) as ProfileBrief | null
}

/** What the viewer does to their own row. */
export type SelfWrite = 'join' | 'joinWaitlist' | 'request' | 'leave'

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
