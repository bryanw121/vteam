import type { ChatGameEvent, ChatGameRow, ChatSilenceRow, ChatSilenceWithProfile, ConversationLookupRow, ConversationRow } from '../../types'

/**
 * Chat rules (refactor 7/12): how rows become what the UI works with. Plain functions, no React or
 * Supabase (layers, docs/agents/layout.md).
 */

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null)

/** One conversation read on its own → the list's row shape (no last message or count: the header doesn't show them). */
export function conversationFromLookup(row: ConversationLookupRow, myId: string): ConversationRow {
  const club = one(row.clubs)
  const me = row.conversation_members.find(m => m.user_id === myId)
  const other = row.type === 'dm' ? row.conversation_members.find(m => m.user_id !== myId) : undefined
  const otherProfile = one(other?.profiles)
  return {
    conversation_id: row.id,
    type: row.type,
    club_id: row.club_id,
    created_at: row.created_at,
    last_message_id: null,
    last_message_content: null,
    last_message_image_url: null,
    last_message_at: null,
    last_message_deleted_at: null,
    last_sender_id: null,
    last_sender_username: null,
    last_sender_first_name: null,
    last_sender_last_name: null,
    unread_count: 0,
    other_user_id: otherProfile?.id ?? other?.user_id ?? null,
    other_user_username: otherProfile?.username ?? null,
    other_user_first_name: otherProfile?.first_name ?? null,
    other_user_last_name: otherProfile?.last_name ?? null,
    other_user_avatar_url: otherProfile?.avatar_url ?? null,
    other_user_selected_border: otherProfile?.selected_border ?? null,
    club_name: club?.name ?? null,
    club_avatar_url: club?.avatar_url ?? null,
    my_last_read_at: me?.last_read_at ?? null,
  }
}

/** A blocked person's row, its profile embed flattened. */
export function silenceFromRow(r: ChatSilenceRow): ChatSilenceWithProfile {
  return { silenced_user_id: r.silenced_user_id, created_at: r.created_at, profiles: one(r.profiles) }
}

/** The card's game from a read of `CHAT_GAME_SELECT` and the viewer's row (shared with the messages read, #643). */
export function chatGameFromRow(row: ChatGameRow, myStatus: string | null | undefined): ChatGameEvent {
  const { event_attendees_attending, ...rest } = row
  return {
    ...rest,
    attending: Number(event_attendees_attending?.[0]?.count ?? 0),
    my_status: myStatus === 'attending' || myStatus === 'waitlisted' || myStatus === 'requested' ? myStatus : null,
  }
}

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic'])

/**
 * A picked picture's file extension: the address's own when it is a picture type, else from the
 * type (reliable on web blob/data URLs; may be empty on native file:// addresses).
 */
export function imageExtension(uri: string, mimeType: string): string {
  const fromMime = mimeType.split('/')[1]?.toLowerCase().replace('jpeg', 'jpg') ?? 'jpg'
  const fromUri = uri.split('?')[0].split('.').pop()?.toLowerCase()
  return fromUri && IMAGE_EXTS.has(fromUri) ? fromUri : fromMime
}
