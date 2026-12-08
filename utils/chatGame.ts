/**
 * The game card in chat (Dec 8 2026): what it offers the reader. Pure. Kept apart from
 * utils/sendGame.ts, which only the share sheet uses, so each lands in one web chunk.
 */
import type { ChatGameAction, ChatGameEvent } from '../types'

/**
 * What the game card in chat offers the viewer. Only a free, open game with room joins right
 * from the card; a paid game, one that asks the host, or a full one opens the game page, where
 * Pay, the request and the waitlist live.
 */
export function chatGameAction(
  event: ChatGameEvent,
  viewerId: string | null,
  now: number = Date.now(),
): ChatGameAction {
  if (event.cancelled_at) return { kind: 'cancelled', label: 'Cancelled' }
  const end = Date.parse(event.event_date) + (event.duration_minutes ?? 120) * 60_000
  if (end < now) return { kind: 'over', label: 'See game' }
  const mine = event.my_status
  if (mine === 'attending') return { kind: 'going', label: "You're going" }
  if (mine === 'waitlisted') return { kind: 'waitlisted', label: 'On the waitlist' }
  if (mine === 'requested') return { kind: 'requested', label: 'Asked to join' }
  if (viewerId && event.created_by === viewerId) return { kind: 'open', label: 'See game' }
  const full = event.max_attendees != null && event.attending >= event.max_attendees
  if (full) return { kind: 'open', label: 'Join waitlist' }
  if (event.price != null && event.price > 0) return { kind: 'open', label: `Join · $${formatDollars(event.price)}` }
  if (event.requires_approval) return { kind: 'open', label: 'Ask to join' }
  return { kind: 'join', label: 'Join game' }
}

function formatDollars(price: number): string {
  return Number.isInteger(price) ? String(price) : price.toFixed(2)
}

/** "2 spots left", "Full", "10 going" (no limit). */
export function chatGameSpots(event: Pick<ChatGameEvent, 'attending' | 'max_attendees'>): string {
  if (event.max_attendees == null) return `${event.attending} going`
  const left = event.max_attendees - event.attending
  if (left <= 0) return 'Full'
  return left === 1 ? '1 spot left' : `${left} spots left`
}
