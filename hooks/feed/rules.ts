import { localDateKey, parseEventDate } from '../../utils'
import { sessionConfirmation } from '../../utils/externalFreshness'
import { normalizeExternalSessions, normalizeTournaments } from '../../utils/feedItems'
import { bucketByMonthKey } from '../../utils/monthKeys'
import type { EventCardPreviewRow, EventCardPreviews, EventWithDetails, ExternalSession, MyEventStatus, MyUpcomingEvent, WaitlistRow } from '../../types'

/**
 * The Events feed's rules (refactor 8/12): what goes in which month, whose faces a card shows and
 * which games are the viewer's. Plain functions, no React or Supabase (layers, docs/agents/layout.md).
 */

// ─── The feed's months ────────────────────────────────────────────────────────

/** Merge the three sources, newest previews applied, sorted and bucketed by local month. Pure. */
export function bucketFeed(
  span: string[],
  events: EventWithDetails[],
  tournaments: unknown[] | null,
  external: ExternalSession[] | null,
  previews: EventCardPreviews,
): Record<string, EventWithDetails[]> {
  const combined = [
    ...withEventCardPreviews(events, previews),
    ...normalizeTournaments(tournaments),
    // Outside sessions whose source hasn't been read for a week are left out (utils/externalFreshness).
    ...normalizeExternalSessions((external ?? []).filter(s => sessionConfirmation(s, localDateKey(new Date())).state !== 'hidden')),
  ]
  combined.sort((a, b) => a.event_date.localeCompare(b.event_date))
  return bucketByMonthKey(combined, span)
}

// ─── Faces on game cards ──────────────────────────────────────────────────────

/**
 * Group preview rows by event. Every id in `eventIds` gets an entry (empty when
 * nobody is going yet), so merging the result replaces stale previews too.
 */
export function previewsFromRows(rows: EventCardPreviewRow[], eventIds: string[] = []): EventCardPreviews {
  const byEvent: EventCardPreviews = new Map(eventIds.map(id => [id, []]))
  for (const row of rows) {
    const list = byEvent.get(row.event_id) ?? []
    list.push({
      user_id: row.user_id,
      profiles: {
        id: row.user_id,
        username: row.username,
        first_name: row.first_name,
        last_name: row.last_name,
        avatar_url: row.avatar_url,
      },
    })
    byEvent.set(row.event_id, list)
  }
  return byEvent
}

/** Copy of `events` with `attendee_previews` filled from `previews` (tournaments get none). */
export function withEventCardPreviews(
  events: EventWithDetails[],
  previews: EventCardPreviews,
): EventWithDetails[] {
  return events.map(e => ({
    ...e,
    attendee_previews: e._isTournament ? [] : (previews.get(e.id) ?? e.attendee_previews ?? []),
  }))
}

// ─── The viewer's games ("You're going") ───────────────────────────────────────

/** How many cards the rail renders. The rest are reachable via the Mine filter. */
export const MY_EVENTS_RAIL_CAP = 3

/**
 * The viewer's relationship to one feed event, or null if they have none.
 *
 * Hosting is checked first and outranks an RSVP: a host who also RSVP'd is
 * committed as the host, and that's the more useful label on the card.
 *
 * `my_attendance` is a viewer-scoped embed (0–1 rows). Rows from callers that
 * still embed the attending-only view carry no `status` — treat those as
 * attending rather than dropping them, so an older query can't blank the rail.
 */
export function myStatusFor(event: EventWithDetails, userId: string): MyEventStatus | null {
  if (event.created_by === userId) return 'hosting'
  const row = (event.my_attendance ?? []).find(a => a.user_id === userId)
  if (!row) return null
  switch (row.status ?? 'attending') {
    case 'attending':  return 'attending'
    case 'waitlisted': return 'waitlisted'
    case 'requested':  return 'requested'
    // A denied request is not a commitment — the viewer isn't going anywhere.
    default:           return null
  }
}

/**
 * When the event stops being "upcoming".
 *
 * Deliberately the *end* of the event, not its start: someone standing in the
 * gym at 7:30 for a 7:00 session still needs the card. Matches the `isEventOver`
 * rule on the detail screen.
 */
export function eventEndMs(event: EventWithDetails): number {
  const start = parseEventDate(event.event_date).getTime()
  return start + (event.duration_minutes ?? 0) * 60_000
}

/**
 * Pure derivation: which of the already-loaded feed events is the viewer
 * committed to, soonest first.
 *
 * Tournaments are excluded. They're normalized into the same feed from a
 * different table and carry no attendance rows at all, so they can only ever
 * produce a false "hosting" card for their creator. Team-based tournament
 * registration is its own thing — see the follow-up note in the PR.
 */
export function selectMyUpcomingEvents(
  events: EventWithDetails[],
  userId: string | null,
  nowMs: number,
): MyUpcomingEvent[] {
  if (!userId) return []
  const out: MyUpcomingEvent[] = []
  for (const event of events) {
    if (event._isTournament || event._external) continue
    const status = myStatusFor(event, userId)
    if (!status) continue
    const endMs = eventEndMs(event)
    if (endMs <= nowMs) continue
    out.push({
      event,
      status,
      waitlistPosition: null,
      inProgress: parseEventDate(event.event_date).getTime() <= nowMs,
    })
  }
  return out.sort((a, b) => a.event.event_date.localeCompare(b.event.event_date))
}

/** The viewer's place in each event's waitlist, from its waitlisted rows oldest first. */
export function waitlistPositionsFor(rows: WaitlistRow[], userId: string): Record<string, number> {
  const seenPerEvent: Record<string, number> = {}
  const next: Record<string, number> = {}
  for (const row of rows) {
    const rank = (seenPerEvent[row.event_id] = (seenPerEvent[row.event_id] ?? 0) + 1)
    if (row.user_id === userId) next[row.event_id] = rank
  }
  return next
}
