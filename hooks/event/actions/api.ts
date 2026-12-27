import { supabase } from '../../../lib/supabase'
import { CHEER_SELECT, COHOST_SELECT, COMMENT_SELECT, GUEST_SELECT } from '../../../constants'
import { EVENT_CARD_LIST_SELECT } from '../../../constants/events'
import { yearStartIso } from '../../../utils/recap'
import type {
  CancelEventArgs, CancelEventResult, Cheer, ClaimBringItemArgs, CourtQueue, CourtQueueRule, CourtQueueState, EventCohostWithProfile,
  EventCommentPostVars, EventCommentWithAuthor, EventGuest, EventPaymentRow, EventWithDetails, Json,
  MyGameRecap, PendingCheer, ReleaseBringItemArgs, SetNoShowArgs, SetRunningLateArgs, TeamAssignment,
} from '../../../types'
import { ruleColumns } from '../../../utils/courtQueue'
import { attachEventCardPreviews } from '../../feed/api'
import { courtQueueFromRow, myTeamSpotFrom, recapFrom, splitTeamDraft, type CourtQueueRow } from '../rules'

/**
 * What the game page writes, and the small reads only it makes. Each THROWS on a Supabase
 * `{ error }` so useMutation and useQuery see the failure. Only the page imports this, so it stays in
 * the page's own chunk: the reads a feed card starts early are in ../api.ts.
 */

// ─── The game ─────────────────────────────────────────────────────────────────

/**
 * Calls off the viewer's game. With anyone else on it, it's kept as cancelled: they're told and paid
 * spots are settled. With nobody else, it's deleted. The server decides which (cancel_event).
 */
export async function cancelEvent(eventId: string): Promise<CancelEventResult> {
  const args: CancelEventArgs = { p_event_id: eventId }
  const { data, error } = await supabase.rpc('cancel_event', args)
  if (error) throw error
  return data as CancelEventResult
}

// ─── Who is in (the viewer's own row is written by writeSelf in ../api.ts) ────

/** The player hears back from the server (notify_join_request_change trigger, #495). */
export async function answerRequest(eventId: string, requestedUserId: string, approve: boolean, reason: string | null): Promise<void> {
  const { error } = await supabase
    .from('event_attendees')
    .update({ status: approve ? 'attending' : 'denied', denial_reason: reason })
    .eq('event_id', eventId)
    .eq('user_id', requestedUserId)
  if (error) throw error
}

export async function moveOffWaitlist(eventId: string, waitlistUserId: string): Promise<void> {
  const { error } = await supabase
    .from('event_attendees')
    .update({ status: 'attending' })
    .eq('event_id', eventId)
    .eq('user_id', waitlistUserId)
  if (error) throw error
}

export async function setNoShowFlag(eventId: string, targetUserId: string, value: boolean): Promise<void> {
  const args: SetNoShowArgs = { p_event_id: eventId, p_user_id: targetUserId, p_value: value }
  // TEMPORARY cast: set_no_show isn't in types/database.ts until it is regenerated from live after merge.
  const { error } = await supabase.rpc('set_no_show', args)
  if (error) throw error
}

/**
 * Running late (#800): the viewer tells the host they'll be `minutes` late (null takes it back). The
 * server checks they're going, not the host, and inside the window, and tells the host and co-hosts.
 */
export async function setRunningLate(eventId: string, minutes: number | null): Promise<void> {
  const args: SetRunningLateArgs = { p_event_id: eventId, p_minutes: minutes }
  // TEMPORARY cast: set_running_late isn't in types/database.ts until it is regenerated from live after merge.
  const { error } = await supabase.rpc('set_running_late' as never, args as never)
  if (error) throw error
}

/**
 * The host takes someone else off the roster (`__tests__/attendanceWrites.test.ts` reads `target.userId`).
 * No row deleted usually means they were already off it (a co-host was first, or a slow first try did
 * save): fine when a fresh look agrees, an error when they're still there.
 */
export async function removeAttendee(eventId: string, target: { userId: string }): Promise<void> {
  const { data: rows, error } = await supabase
    .from('event_attendees')
    .delete()
    .eq('event_id', eventId)
    .eq('user_id', target.userId)
    .select('user_id')
  if (error) throw error
  if (rows?.length) return
  const left = await supabase.from('event_attendees').select('user_id').eq('event_id', eventId).eq('user_id', target.userId)
  if (left.error) throw left.error
  if (left.data?.length) throw new Error('Removing a player deleted no row and they are still in')
}

/** The same for a +1. */
export async function removeGuest(guestId: string): Promise<void> {
  const { data: rows, error } = await supabase.from('event_guests').delete().eq('id', guestId).select('id')
  if (error) throw error
  if (rows?.length) return
  const left = await supabase.from('event_guests').select('id').eq('id', guestId)
  if (left.error) throw left.error
  if (left.data?.length) throw new Error('Removing a +1 deleted no row and it is still there')
}

/** The database may waitlist the guest if the event filled up meanwhile: the saved row says. */
export async function insertGuest(args: {
  eventId: string; addedBy: string; firstName: string; lastName: string; status: 'attending' | 'waitlisted'
}): Promise<EventGuest> {
  const { data: row, error } = await supabase
    .from('event_guests')
    .insert({
      event_id: args.eventId,
      added_by: args.addedBy,
      first_name: args.firstName.trim(),
      last_name: args.lastName.trim(),
      status: args.status,
    })
    .select(GUEST_SELECT)
    .single()
  if (error) throw error
  return row as EventGuest
}

/** A +1 who's on VTeam. Resolves to the status the server saved. */
export async function addPlayerPlusOne(eventId: string, playerId: string): Promise<string> {
  const { data, error } = await supabase.rpc('add_player_plus_one', { p_event_id: eventId, p_user_id: playerId })
  if (error) throw error
  return data as string
}

/** The host's reason for denying the viewer (readable by them and the event's hosts only). */
export async function fetchMyDenialReason(eventId: string, userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('event_attendee_denials')
    .select('reason')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data?.reason ?? null
}

/** Whose Team pass the viewer is on in this game, if any. */
export async function fetchMyTeamSpot(eventId: string, userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('event_attendees')
    .select('pass_hold_id, added_by')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return myTeamSpotFrom(data as { pass_hold_id: string | null; added_by: string | null } | null)
}

// ─── Co-hosts ─────────────────────────────────────────────────────────────────

/** The co-host hears about it from the server (notify_cohost_added trigger, #495). */
export async function addCohost(eventId: string, cohostUserId: string, addedBy: string): Promise<EventCohostWithProfile> {
  const { data: row, error } = await supabase
    .from('event_cohosts')
    .insert({ event_id: eventId, user_id: cohostUserId, added_by: addedBy })
    .select(COHOST_SELECT)
    .single()
  if (error) throw error
  return row as EventCohostWithProfile
}

export async function removeCohost(eventId: string, cohostUserId: string): Promise<void> {
  const { error } = await supabase.from('event_cohosts').delete().eq('event_id', eventId).eq('user_id', cohostUserId)
  if (error) throw error
}

// ─── Teams ────────────────────────────────────────────────────────────────────

/** Saves every player's and guest's team. Throws when a player's save touched no row (RLS). */
export async function saveTeamDraft(eventId: string, draft: Record<string, TeamAssignment>, guestIds: Set<string>): Promise<void> {
  const { players, guests } = splitTeamDraft(draft, guestIds)
  const attendeeResults = await Promise.all(
    players.map(([uid, { team, pinned }]) =>
      supabase.from('event_attendees').update({ team_number: team, team_pinned: pinned })
        .eq('event_id', eventId).eq('user_id', uid).select('user_id'),
    ),
  )
  const failed = attendeeResults.find(r => r.error)
  if (failed?.error) throw failed.error
  if (attendeeResults.some(r => !r.data || r.data.length === 0)) {
    throw new Error('Saving teams changed no row')
  }
  await Promise.all(
    guests.map(([gid, { team, pinned }]) =>
      supabase.from('event_guests').update({ team_number: team, team_pinned: pinned }).eq('id', gid),
    ),
  )
}

// ─── Court queue (#333) ───────────────────────────────────────────────────────

const COURT_QUEUE_COLUMNS = 'event_id, rule, stay_max, state, version, ended_at, updated_at'

export async function fetchCourtQueue(eventId: string): Promise<CourtQueue | null> {
  const { data, error } = await supabase.from('event_court_queues').select(COURT_QUEUE_COLUMNS).eq('event_id', eventId).maybeSingle()
  if (error) throw error
  return courtQueueFromRow(data as CourtQueueRow | null)
}

/** Refused (PT409) when another phone saved since `expected`. */
export async function saveCourtQueue(
  eventId: string,
  vars: { state: CourtQueueState; rule: CourtQueueRule; ended?: boolean; expected: number },
): Promise<CourtQueue | null> {
  const cols = ruleColumns(vars.rule)
  const { data, error } = await supabase.rpc('save_court_queue', {
    p_event_id: eventId,
    p_courts: vars.state.courts.length,
    p_rule: cols.rule,
    p_stay_max: cols.stay_max as number,
    p_state: vars.state as unknown as Json,
    p_expected: vars.expected,
    p_ended: vars.ended ?? false,
  })
  if (error) throw error
  return courtQueueFromRow(data as unknown as CourtQueueRow)
}

// ─── Cheers ───────────────────────────────────────────────────────────────────

export async function fetchMyCheers(eventId: string, giverId: string): Promise<Cheer[]> {
  const { data, error } = await supabase.from('cheers').select(CHEER_SELECT).eq('event_id', eventId).eq('giver_id', giverId)
  if (error) throw error
  return (data ?? []) as Cheer[]
}

export async function sendCheers(eventId: string, giverId: string, rows: PendingCheer[]): Promise<Cheer[]> {
  const { data, error } = await supabase
    .from('cheers')
    .insert(rows.map(p => ({ event_id: eventId, giver_id: giverId, receiver_id: p.receiverId, cheer_type: p.cheerType })))
    .select(CHEER_SELECT)
  if (error) throw error
  return (data ?? []) as Cheer[]
}

export async function revokeCheer(eventId: string, giverId: string, cheer: PendingCheer): Promise<void> {
  const { error } = await supabase.from('cheers').delete()
    .eq('event_id', eventId).eq('giver_id', giverId)
    .eq('receiver_id', cheer.receiverId).eq('cheer_type', cheer.cheerType)
  if (error) throw error
}

export async function revokeAllCheers(eventId: string, giverId: string): Promise<void> {
  const { error } = await supabase.from('cheers').delete().eq('event_id', eventId).eq('giver_id', giverId)
  if (error) throw error
}

// ─── Discussion ───────────────────────────────────────────────────────────────

export async function insertComment(
  eventId: string, userId: string, vars: EventCommentPostVars & { parentId: string | null },
): Promise<EventCommentWithAuthor> {
  const { data: row, error } = await supabase
    .from('event_comments')
    .insert({
      event_id: eventId,
      user_id: userId,
      body: vars.body,
      is_announcement: vars.isAnnouncement,
      mentions: vars.mentionIds,
      parent_id: vars.parentId,
    })
    .select(COMMENT_SELECT)
    .single()
  if (error) throw error
  return row as EventCommentWithAuthor
}

/** Edits a comment, or soft-deletes it (`deleted_at`): replies hang off the row. */
export async function updateComment(
  commentId: string, patch: { body?: string; edited_at?: string; deleted_at?: string },
): Promise<EventCommentWithAuthor> {
  const { data: row, error } = await supabase
    .from('event_comments')
    .update(patch)
    .eq('id', commentId)
    .select(COMMENT_SELECT)
    .single()
  if (error) throw error
  return row as EventCommentWithAuthor
}

// ─── "I've paid" (#6) ─────────────────────────────────────────────────────────

/**
 * "I've paid" rows on this event that RLS lets the viewer read. `refunded`: the host refunded
 * them in Squarespace and they're still in (#454), shown as Refunded instead of Paid.
 */
export async function fetchEventPayments(eventId: string): Promise<EventPaymentRow[]> {
  const { data, error } = await supabase.from('event_payments').select('user_id, refunded_at').eq('event_id', eventId)
  if (error) throw error
  return (data ?? []).map(r => ({ user_id: r.user_id, refunded: !!r.refunded_at }))
}

export async function setPaidFlag(eventId: string, userId: string, paid: boolean): Promise<void> {
  const res = paid
    ? await supabase.from('event_payments').upsert(
        { event_id: eventId, user_id: userId },
        { onConflict: 'event_id,user_id', ignoreDuplicates: true },
      )
    : await supabase.from('event_payments').delete().eq('event_id', eventId).eq('user_id', userId)
  if (res.error) throw res.error
}

// ─── What to bring (#256; the list itself is read by ../setup/api.ts) ─────────

export async function claimBringItem(itemId: string, quantity: number): Promise<void> {
  const args: ClaimBringItemArgs = { p_item_id: itemId, p_quantity: quantity }
  const { error } = await supabase.rpc('claim_bring_item', args)
  if (error) throw error
}

export async function releaseBringItem(itemId: string): Promise<void> {
  const args: ReleaseBringItemArgs = { p_item_id: itemId }
  const { error } = await supabase.rpc('release_bring_item', args)
  if (error) throw error
}

// ─── After the game (#227) ────────────────────────────────────────────────────

/** Points paid for it (own rows only), cheers received at it, and games played that year. */
export async function fetchMyGameRecap(eventId: string, userId: string, eventDate: string): Promise<MyGameRecap> {
  const [points, cheers, games] = await Promise.all([
    supabase.from('point_events').select('amount').eq('user_id', userId).eq('event_id', eventId),
    supabase.from('cheers').select('id', { count: 'exact', head: true }).eq('event_id', eventId).eq('receiver_id', userId),
    supabase.from('event_attendees').select('event_id, events!inner(event_date)', { count: 'exact', head: true })
      .eq('user_id', userId).eq('status', 'attending').is('events.cancelled_at', null)
      .gte('events.event_date', yearStartIso(eventDate)).lte('events.event_date', new Date().toISOString()),
  ])
  for (const r of [points, cheers, games]) if (r.error) throw r.error
  return recapFrom((points.data ?? []) as { amount: number }[], cheers.count, games.count)
}

/** The host's soonest upcoming, uncancelled game, with the faces on its card. */
export async function fetchHostNextGame(hostId: string): Promise<EventWithDetails | null> {
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_CARD_LIST_SELECT)
    .eq('created_by', hostId)
    .is('cancelled_at', null)
    .gt('event_date', new Date().toISOString())
    .order('event_date', { ascending: true })
    .limit(1)
  if (error) throw error
  const rows = (data ?? []) as unknown as EventWithDetails[]
  return rows.length ? (await attachEventCardPreviews(rows))[0] : null
}
