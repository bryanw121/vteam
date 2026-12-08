/**
 * Sending a game in vteam chat (Dec 8 2026): the share sheet offers vteam people first, like
 * sending a reel, then a row to share outside vteam. Pure rules, no React or Supabase.
 */
import { eventShareMessage } from './eventShare'
import { profileDisplayName } from './index'
import type { ChatGameAction, ChatGameEvent, ConversationRow, MemberSearchResult, SendFace } from '../types'

/** Faces shown before any search: the most recent chats. */
export const SEND_FACES_MAX = 12
/** People from search, after the matching chats. */
export const SEND_SEARCH_PEOPLE_MAX = 8

/** The text a game message carries: what older builds, previews and push show instead of the card. */
export function gameMessageText(title: string | undefined, eventDate: string | undefined, link: string): string {
  return `${eventShareMessage(title, eventDate)}\n${link}`
}

function dmName(row: ConversationRow): string {
  return profileDisplayName({
    username: row.other_user_username ?? 'Player',
    first_name: row.other_user_first_name,
    last_name: row.other_user_last_name,
  })
}

/**
 * Chats to offer, most recent first: club chats and DMs, never a DM whose other person deleted
 * their account or one with someone the viewer silenced.
 */
export function sendFaces(rows: readonly ConversationRow[], silenced: ReadonlySet<string> = new Set()): SendFace[] {
  const recent = [...rows].sort((a, b) => (b.last_message_at ?? b.created_at).localeCompare(a.last_message_at ?? a.created_at))
  const out: SendFace[] = []
  for (const row of recent) {
    if (row.type === 'club') {
      out.push({ key: `c:${row.conversation_id}`, conversationId: row.conversation_id, userId: null, name: row.club_name ?? 'Club chat', avatar: row.club_avatar_url, club: true })
    } else if (row.other_user_id && !silenced.has(row.other_user_id)) {
      out.push({ key: `c:${row.conversation_id}`, conversationId: row.conversation_id, userId: row.other_user_id, name: dmName(row), avatar: row.other_user_avatar_url, club: false })
    }
  }
  return out
}

/**
 * What a search shows: chats whose name matches, then people from the member search who
 * aren't already one of those chats (a new DM is made when they're sent to).
 */
export function searchFaces(
  query: string,
  faces: readonly SendFace[],
  people: readonly MemberSearchResult[],
  myId: string,
  silenced: ReadonlySet<string> = new Set(),
): SendFace[] {
  const q = query.trim().toLowerCase()
  if (!q) return faces.slice(0, SEND_FACES_MAX)
  const chats = faces.filter(f => f.name.toLowerCase().includes(q))
  const known = new Set(faces.map(f => f.userId).filter(Boolean))
  const extra = people
    .filter(p => p.id !== myId && !known.has(p.id) && !silenced.has(p.id))
    .slice(0, SEND_SEARCH_PEOPLE_MAX)
    .map<SendFace>(p => ({
      key: `u:${p.id}`,
      conversationId: null,
      userId: p.id,
      name: profileDisplayName({ username: p.username, first_name: p.first_name, last_name: p.last_name }),
      avatar: p.avatar_url,
      club: false,
      handle: `@${p.username}`,
    }))
  return [...chats, ...extra]
}

/** "Sent to Ana", "Sent to Ana and Leo", "Sent to Ana, Leo and 2 more". */
export function sentText(names: readonly string[]): string {
  if (names.length === 0) return 'Sent'
  if (names.length === 1) return `Sent to ${names[0]}`
  if (names.length === 2) return `Sent to ${names[0]} and ${names[1]}`
  return `Sent to ${names[0]}, ${names[1]} and ${names.length - 2} more`
}

/**
 * "Send to Ana", or "Send separately" for two or more: each person gets it in their own chat.
 * vteam has no group chats yet; when it does, "Create group" goes beside this, like Instagram.
 */
export function sendLabel(picked: readonly SendFace[]): string {
  if (picked.length === 1) return `Send to ${picked[0].name.split(' ')[0]}`
  return 'Send separately'
}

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
