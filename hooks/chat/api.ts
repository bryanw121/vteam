/**
 * Chat's Supabase calls (refactor 7/12, ideas/refactor-plan.md), modeled on
 * hooks/tournament/api.ts: explicit columns, typed results, a THROW on a Supabase `{ error }`.
 * The chat list, read marks, blocked people and direct messages: what the first load needs (the
 * tab badge). A room's own calls are in hooks/chat/room/api.ts, so they stay out of it.
 * Live updates stay in lib/realtime (bindings in utils/chatUtils).
 */
import { supabase } from '../../lib/supabase'
import { sortConversations } from '../../utils/chatUtils'
import { conversationFromLookup, silenceFromRow } from './rules'
import type { ChatSilenceRow, ChatSilenceWithProfile, ConversationLookupRow, ConversationRow, TablesInsert } from '../../types'

// ─── The chat list and read marks ─────────────────────────────────────────────

/** The viewer's chats with their last message and unread count, newest first. */
export async function fetchConversations(): Promise<ConversationRow[]> {
  const { data, error } = await supabase.rpc('get_my_conversations')
  if (error) throw error
  return sortConversations(((data ?? []) as ConversationRow[]).map(r => ({ ...r, unread_count: Number(r.unread_count ?? 0) })))
}

/** Saves that the viewer has read this chat (the server's clock, never the phone's). */
export async function saveConversationRead(conversationId: string): Promise<void> {
  const { error } = await supabase.rpc('mark_conversation_read', { p_conversation_id: conversationId })
  if (error) throw error
}

/** Marks every chat read in one call; how many the server marked. */
export async function saveAllConversationsRead(): Promise<number> {
  const { data, error } = await supabase.rpc('mark_all_conversations_read')
  if (error) throw error
  return Number(data ?? 0)
}

/** One header row, for a room opened before (or without) the list: one request, no message aggregates. */
export async function fetchConversationRow(conversationId: string, myId: string): Promise<ConversationRow | null> {
  const { data, error } = await supabase
    .from('conversations')
    .select(`
      id, type, club_id, created_at,
      clubs!conversations_club_id_fkey (name, avatar_url),
      conversation_members!conversation_members_conversation_id_fkey (
        user_id, last_read_at,
        profiles!conversation_members_user_id_fkey (id, username, first_name, last_name, avatar_url, selected_border)
      )
    `)
    .eq('id', conversationId)
    .maybeSingle()
  if (error) throw error
  return data ? conversationFromLookup(data as ConversationLookupRow, myId) : null
}

// ─── Direct messages ──────────────────────────────────────────────────────────

/** The viewer's chat with this person: the one they have, or a new one. */
export async function findOrCreateDm(otherUserId: string): Promise<string> {
  const { data, error } = await supabase.rpc('find_or_create_dm', { other_user_id: otherUserId })
  if (error) throw error
  if (!data) throw new Error('find_or_create_dm returned no conversation')
  return String(data)
}

/** Posts one message without reading it back (a note to the host, a game sent to a friend). */
export async function postMessage(row: TablesInsert<'messages'>): Promise<void> {
  const { error } = await supabase.from('messages').insert(row)
  if (error) throw error
}

// ─── Blocked people (`chat_silences`) ─────────────────────────────────────────

const SILENCE_SELECT = `
  silenced_user_id,
  created_at,
  profiles!chat_silences_silenced_user_id_fkey (
    id, username, first_name, last_name, avatar_url
  )
`

/** The people this player blocked, newest first. */
export async function fetchSilences(userId: string): Promise<ChatSilenceWithProfile[]> {
  const { data, error } = await supabase
    .from('chat_silences')
    .select(SILENCE_SELECT)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return ((data ?? []) as ChatSilenceRow[]).map(silenceFromRow)
}

export async function insertSilence(userId: string, silencedUserId: string): Promise<void> {
  const { error } = await supabase
    .from('chat_silences')
    .insert({ user_id: userId, silenced_user_id: silencedUserId })
  if (error) throw error
}

export async function deleteSilence(userId: string, silencedUserId: string): Promise<void> {
  const { error } = await supabase
    .from('chat_silences')
    .delete()
    .eq('user_id', userId)
    .eq('silenced_user_id', silencedUserId)
  if (error) throw error
}
