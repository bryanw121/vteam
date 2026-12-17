/**
 * One chat room's Supabase calls (refactor 7/12): its messages, reactions and pictures, who can be
 * mentioned, and games sent in it. Apart from hooks/chat/api.ts, which the first load needs.
 * Explicit columns, typed results, a THROW on a Supabase `{ error }` unless a call says otherwise.
 */
import { supabase } from '../../../lib/supabase'
import { CHAT_IMAGES_BUCKET, CHAT_IMAGE_SIGNED_URL_TTL_SEC } from '../../../constants'
import { CHAT_GAME_SELECT, PROFILE_BRIEF } from '../../../constants/selects'
import { chatGameFromRow } from '../rules'
import type { ChatGameEvent, ChatGameRow, MentionProfile, MessagePageRow, MessageWithDetails, ReplySnapshot, SenderProfile, TablesInsert } from '../../../types'

const MESSAGE_SELECT = `
  id, conversation_id, sender_id, content, image_url, event_id, reply_to_id, created_at, deleted_at, edited_at,
  profiles!messages_sender_id_fkey (${PROFILE_BRIEF}),
  message_reactions (message_id, user_id, emoji, created_at)
`

// Separate select for reply-to messages — avoids the ambiguous PostgREST self-join
const REPLY_SELECT = `id, content, image_url, deleted_at, profiles!messages_sender_id_fkey (id, username, first_name, last_name)`

/**
 * A game sent in chat comes with its message (#643): the card's facts and the viewer's own row,
 * filtered to the viewer, so the card draws with its bubble instead of after two more reads each.
 */
const MESSAGE_PAGE_SELECT = `${MESSAGE_SELECT}, game:events(${CHAT_GAME_SELECT}, my:event_attendees(status, user_id))`

export const MESSAGES_PAGE = 40

// ─── Reading messages ─────────────────────────────────────────────────────────

/** The newest messages (or those before `before`), newest first: the order the inverted native list wants. */
export async function fetchMessageRows(conversationId: string, userId: string | null, before?: string): Promise<MessagePageRow[]> {
  let query = supabase
    .from('messages')
    .select(userId ? MESSAGE_PAGE_SELECT : MESSAGE_SELECT)
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(MESSAGES_PAGE)
  if (userId) query = query.eq('game.my.user_id', userId)
  if (before) query = query.lt('created_at', before)
  const { data, error } = await query
  if (error) throw error
  return (data ?? []) as unknown as MessagePageRow[]
}

/** Quoted messages by id. A refusal gives none: the message shows without its quote. */
export async function fetchReplies(ids: string[]): Promise<ReplySnapshot[]> {
  const { data } = await supabase.from('messages').select(REPLY_SELECT).in('id', ids)
  return (data ?? []) as ReplySnapshot[]
}

/** One quoted message, null when it can't be read. */
export async function fetchReply(id: string): Promise<ReplySnapshot | null> {
  const { data } = await supabase.from('messages').select(REPLY_SELECT).eq('id', id).maybeSingle()
  return (data as ReplySnapshot | null) ?? null
}

/** A sender's brief profile, null when it can't be read. */
export async function fetchSenderProfile(userId: string): Promise<SenderProfile | null> {
  const { data, error } = await supabase.from('profiles').select(PROFILE_BRIEF).eq('id', userId).maybeSingle()
  return error || !data ? null : (data as SenderProfile)
}

// ─── Writing messages ─────────────────────────────────────────────────────────

/**
 * Posts a message and returns it as saved. The id is made on the device, so a retry after a lost
 * response can't post twice: a duplicate id means the first attempt landed, so that message is read
 * back (null when it can't be: it is still sent).
 */
export async function sendMessageRow(row: TablesInsert<'messages'> & { id: string }): Promise<MessageWithDetails | null> {
  const { data, error } = await supabase.from('messages').insert(row).select(MESSAGE_SELECT).single()
  if (error?.code === '23505') {
    const existing = await supabase.from('messages').select(MESSAGE_SELECT).eq('id', row.id).maybeSingle()
    return (existing.data as MessageWithDetails | null) ?? null
  }
  if (error) throw error
  if (!data) throw new Error('Message not returned')
  return data as MessageWithDetails
}

export async function editMessageText(id: string, content: string, editedAt: string): Promise<void> {
  const { data, error } = await supabase
    .from('messages')
    .update({ content, edited_at: editedAt })
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Message not updated')
}

export async function markMessageDeleted(id: string, deletedAt: string): Promise<void> {
  const { data, error } = await supabase
    .from('messages')
    .update({ deleted_at: deletedAt })
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Message not deleted')
}

// ─── Reactions ────────────────────────────────────────────────────────────────

/** Adds a reaction; one that is already there (a double tap, another device) counts as added. */
export async function addReaction(messageId: string, userId: string, emoji: string): Promise<void> {
  const { error } = await supabase
    .from('message_reactions')
    .insert({ message_id: messageId, user_id: userId, emoji })
  if (error && error.code !== '23505') throw error
}

export async function removeReaction(messageId: string, userId: string, emoji: string): Promise<void> {
  const { error } = await supabase
    .from('message_reactions')
    .delete()
    .eq('message_id', messageId)
    .eq('user_id', userId)
    .eq('emoji', emoji)
  if (error) throw error
}

// ─── Pictures (private bucket) ────────────────────────────────────────────────

export async function uploadChatImage(path: string, body: Blob, contentType: string): Promise<void> {
  const { error } = await supabase.storage
    .from(CHAT_IMAGES_BUCKET)
    .upload(path, body, { contentType })
  if (error) throw error
}

/** A short-lived address for a picture, null when the viewer may not see it. */
export async function signChatImageUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(CHAT_IMAGES_BUCKET).createSignedUrl(path, CHAT_IMAGE_SIGNED_URL_TTL_SEC)
  return error || !data?.signedUrl ? null : data.signedUrl
}

// ─── Mentions and games ───────────────────────────────────────────────────────

/** A club's members but the viewer, for @mentions. */
export async function fetchClubMentionables(clubId: string, viewerId: string | null): Promise<MentionProfile[]> {
  const { data, error } = await supabase
    .from('club_members')
    .select('profiles!club_members_user_id_fkey(id, username, first_name, last_name)')
    .eq('club_id', clubId)
    .neq('user_id', viewerId ?? '')
  if (error) throw error
  return ((data ?? []) as unknown as { profiles: MentionProfile | null }[]).flatMap(row => (row.profiles ? [row.profiles] : []))
}

/** A game sent in chat and the viewer's place in it; null when the game is gone. */
export async function fetchChatGame(eventId: string, userId: string | null): Promise<ChatGameEvent | null> {
  const [game, mine] = await Promise.all([
    supabase.from('events').select(CHAT_GAME_SELECT).eq('id', eventId).maybeSingle(),
    userId
      ? supabase.from('event_attendees').select('status').eq('event_id', eventId).eq('user_id', userId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  if (game.error) throw game.error
  if (!game.data) return null
  return chatGameFromRow(game.data as unknown as ChatGameRow, (mine.data as { status?: string } | null)?.status)
}
