import { useCallback, useEffect, useRef, useState } from 'react'
import { getQueryData, setQueryData, useMutation } from '../lib/query'
import { useRealtimeChannel } from '../lib/realtime'
import { NETWORK_ERROR_MESSAGE } from '../constants'
import { failedWriteMessage, isBlockedByRecipientError, isObjectionableError } from '../lib/toast'
import { useSession } from '../contexts/session'
import {
  applyMessageUpdate,
  applyReactionChange,
  buildIncomingMessage,
  chatAlert,
  chatTopics,
  confirmSent,
  createDebouncedCall,
  mergeLatestPage,
  userBindings,
  newMessageId,
  reactionsBindings,
  replySnapshotOf,
  upsertIncoming,
} from '../utils/chatUtils'
import {
  applyOwnMessageToConversations,
  markConversationOpen,
  markConversationRead,
  profileBriefKey,
} from './useConversations'
import type { DebouncedCall, MessagePageRow, MessageRecord, MessageWithDetails, PendingSend, ReplySnapshot, SenderProfile } from '../types'
import { toProfileBrief } from './profile/rules'
import { chatGameKey } from './chat/chatGameKey'
import { chatGameFromRow, imageExtension } from './chat/rules'
import {
  addReaction,
  editMessageText,
  fetchMessageRows,
  fetchReplies,
  fetchReply,
  fetchSenderProfile,
  markMessageDeleted,
  MESSAGES_PAGE,
  removeReaction,
  sendMessageRow,
  uploadChatImage,
} from './chat/room/api'

/** markRead runs at most once per second of activity, and only for a first open or a new incoming message. */
export const MARK_READ_DEBOUNCE_MS = 1_000
const RECONNECT_REFRESH_DEBOUNCE_MS = 300

// ── Sender profile cache (lib/query `profile:<id>:brief`) ────────────────────

/** Fetched rows are the newest copy: always overwrite (a renamed sender or new avatar shows at once). */
function rememberProfile(p: SenderProfile | null | undefined): void {
  if (!p?.id) return
  const next = toProfileBrief(p)
  const cached = getQueryData<SenderProfile>(profileBriefKey(p.id))
  // Skip identical writes: every page of messages would otherwise re-notify readers.
  if (cached && (Object.keys(next) as (keyof SenderProfile)[]).every(k => cached[k] === next[k])) return
  setQueryData(profileBriefKey(p.id), next)
}

const profileRequests = new Map<string, Promise<SenderProfile | null>>()

/** The sender's brief profile: cached, or fetched once (concurrent callers share the request). */
export function ensureSenderProfile(userId: string): Promise<SenderProfile | null> {
  const cached = getQueryData<SenderProfile>(profileBriefKey(userId))
  if (cached) return Promise.resolve(cached)
  const inFlight = profileRequests.get(userId)
  if (inFlight) return inFlight
  const req = (async () => {
    const p = await fetchSenderProfile(userId)
    profileRequests.delete(userId)
    if (!p) return null
    setQueryData(profileBriefKey(userId), p)
    return p
  })()
  profileRequests.set(userId, req)
  return req
}

/** Attach reply quotes: resolved from the page itself where possible, the rest in one `IN` query. */
async function attachReplyTo(rows: MessageWithDetails[]): Promise<MessageWithDetails[]> {
  const byId = new Map(rows.map(r => [r.id, r]))
  const missing = [...new Set(rows.filter(r => r.reply_to_id && !byId.has(r.reply_to_id)).map(r => r.reply_to_id!))]
  const fetched = new Map<string, ReplySnapshot>()
  if (missing.length) {
    for (const r of await fetchReplies(missing)) fetched.set(r.id, r)
  }
  return rows.map(m => {
    if (!m.reply_to_id) return m
    const local = byId.get(m.reply_to_id)
    return { ...m, reply_to: local ? replySnapshotOf(local) : fetched.get(m.reply_to_id) ?? null }
  })
}

/** Puts each embedded game in the card's cache, so `useChatGame` finds it there; drops the embed from the row. */
function seedChatGames(rows: MessagePageRow[], userId: string): MessageWithDetails[] {
  return rows.map(({ game, ...row }) => {
    if (game?.id) {
      const { my, ...facts } = game
      setQueryData(chatGameKey(game.id, userId), chatGameFromRow(facts, my?.find(m => m.user_id === userId)?.status))
    }
    return row as MessageWithDetails
  })
}

async function fetchPage(conversationId: string, userId: string | null, before?: string): Promise<MessageWithDetails[]> {
  const raw = await fetchMessageRows(conversationId, userId, before)
  const rows = userId ? seedChatGames(raw, userId) : (raw as MessageWithDetails[])
  rows.forEach(r => rememberProfile(r.profiles))
  // Newest first — the order the inverted native list wants.
  return attachReplyTo(rows)
}

type Updater = MessageWithDetails[] | ((prev: MessageWithDetails[]) => MessageWithDetails[])


/**
 * One room's messages: newest page + older pages on demand, kept current from
 * realtime payloads on `messages:<id>` and `reactions:<id>` (no refetch per
 * event), refetched only on reconnect / pull to refresh. Sends are optimistic;
 * a failed send stays in the list with `_failed` until retried.
 */
export function useMessages(conversationId: string) {
  const { userId } = useSession()
  const [messages, setMessagesState] = useState<MessageWithDetails[]>([])
  const messagesRef = useRef<MessageWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [hasMore, setHasMore] = useState(true)
  const oldestCreatedAt = useRef<string | null>(null)
  const loadingMore = useRef(false)
  /** Bumped per conversation; async results from an older one are dropped. */
  const generation = useRef(0)
  const pendingSends = useRef(new Map<string, PendingSend>())

  const setMessages = useCallback((updater: Updater) => {
    setMessagesState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      messagesRef.current = next
      return next
    })
  }, [])

  // ── markRead: debounced, on first open and on new incoming messages only ──
  const markReadCall = useRef<DebouncedCall | null>(null)
  useEffect(() => {
    const call = createDebouncedCall(() => {
      if (!userId) return
      markConversationRead(userId, conversationId)
    }, MARK_READ_DEBOUNCE_MS)
    markReadCall.current = call
    return () => {
      // Leaving within the debounce window still records the read.
      call.flush()
      if (markReadCall.current === call) markReadCall.current = null
    }
  }, [conversationId, userId])
  const scheduleMarkRead = useCallback(() => markReadCall.current?.schedule(), [])

  // While mounted, new messages here don't bump this conversation's unread count in the list.
  useEffect(() => markConversationOpen(conversationId), [conversationId])

  // ── Initial page ──────────────────────────────────────────────────────────
  useEffect(() => {
    const gen = ++generation.current
    setMessages([])
    setLoading(true)
    setError(null)
    setHasMore(true)
    oldestCreatedAt.current = null
    pendingSends.current.clear()
    fetchPage(conversationId, userId)
      .then(rows => {
        if (gen !== generation.current) return
        setMessages(prev => mergeLatestPage(prev, rows))
        oldestCreatedAt.current = rows[rows.length - 1]?.created_at ?? null
        setHasMore(rows.length === MESSAGES_PAGE)
        setLoading(false)
        if (rows.length > 0) scheduleMarkRead()
      })
      .catch((e: { message?: string }) => {
        if (gen !== generation.current) return
        console.error('[useMessages] fetch error:', e?.message)
        setError(new Error(e?.message ?? 'Failed to load messages'))
        setLoading(false)
      })
  }, [conversationId, userId, setMessages, scheduleMarkRead])

  const loadMore = useCallback(async () => {
    if (!hasMore || !oldestCreatedAt.current || loadingMore.current) return
    loadingMore.current = true
    const gen = generation.current
    try {
      const rows = await fetchPage(conversationId, userId, oldestCreatedAt.current)
      if (gen !== generation.current) return
      // Older page goes to the END of the array (highest index = visual top of inverted list)
      setMessages(prev => {
        const ids = new Set(prev.map(m => m.id))
        return [...prev, ...rows.filter(r => !ids.has(r.id))]
      })
      if (rows.length) oldestCreatedAt.current = rows[rows.length - 1].created_at
      setHasMore(rows.length === MESSAGES_PAGE)
    } catch (e) {
      console.error('[useMessages] loadMore error:', (e as { message?: string })?.message)
    } finally {
      loadingMore.current = false
    }
  }, [conversationId, userId, hasMore, setMessages])

  /** Re-read the newest page and merge it in (older pages and unsent rows stay). Pull to refresh and reconnect. */
  const refresh = useCallback(async () => {
    const gen = generation.current
    try {
      const rows = await fetchPage(conversationId, userId)
      if (gen !== generation.current) return
      setMessages(prev => mergeLatestPage(prev, rows))
      if (!oldestCreatedAt.current) {
        oldestCreatedAt.current = rows[rows.length - 1]?.created_at ?? null
        setHasMore(rows.length === MESSAGES_PAGE)
      }
      setError(null)
      setLoading(false)
    } catch (e) {
      console.error('[useMessages] refresh error:', (e as { message?: string })?.message)
    }
  }, [conversationId, userId, setMessages])

  const reconnectRefresh = useRef<DebouncedCall | null>(null)
  const refreshRef = useRef(refresh)
  refreshRef.current = refresh
  if (!reconnectRefresh.current) {
    reconnectRefresh.current = createDebouncedCall(() => { void refreshRef.current() }, RECONNECT_REFRESH_DEBOUNCE_MS)
  }
  useEffect(() => () => reconnectRefresh.current?.cancel(), [])
  const onReconnect = useCallback(() => reconnectRefresh.current?.schedule(), [])

  // ── Realtime: rows built from payloads ────────────────────────────────────
  const onInsert = useCallback((payload: { new: MessageRecord }) => {
    const record = payload.new
    if (!record?.id || record.conversation_id !== conversationId) return
    const gen = generation.current
    const sender = getQueryData<SenderProfile>(profileBriefKey(record.sender_id)) ?? null
    const row = buildIncomingMessage(record, sender, messagesRef.current)
    setMessages(prev => upsertIncoming(prev, row))

    if (!sender) {
      // Unknown sender: one profile fetch, cached for every later message.
      void ensureSenderProfile(record.sender_id).then(p => {
        if (!p || gen !== generation.current) return
        setMessages(prev => prev.map(m => (m.sender_id === p.id && !m.profiles ? { ...m, profiles: p } : m)))
      })
    }
    if (record.reply_to_id && !row.reply_to) {
      // Quoting a message older than the loaded pages.
      void fetchReply(record.reply_to_id).then(snap => {
        if (!snap || gen !== generation.current) return
        setMessages(prev => prev.map(m => (m.id === record.id ? { ...m, reply_to: snap } : m)))
      })
    }
    if (record.sender_id !== userId) scheduleMarkRead()
  }, [conversationId, userId, setMessages, scheduleMarkRead])

  const onUpdate = useCallback((payload: { new: MessageRecord }) => {
    if (!payload.new?.id || payload.new.conversation_id !== conversationId) return
    setMessages(prev => applyMessageUpdate(prev, payload.new))
  }, [conversationId, setMessages])

  const onReactionChange = useCallback((payload: Parameters<typeof applyReactionChange>[1]) => {
    setMessages(prev => applyReactionChange(prev, payload))
  }, [setMessages])

  useRealtimeChannel(userId ? chatTopics.user(userId) : null, userBindings({ onMessageInsert: onInsert, onMessageUpdate: onUpdate }), { onReconnect })
  useRealtimeChannel(chatTopics.reactions(conversationId), reactionsBindings({ onChange: onReactionChange }), { onReconnect })

  // ── Send (optimistic, retryable) ──────────────────────────────────────────
  const insertPending = useCallback(async (tempId: string): Promise<boolean> => {
    const pending = pendingSends.current.get(tempId)
    if (!pending || !userId) return false
    const gen = generation.current
    setMessages(prev => prev.map(m => (m.id === tempId ? { ...m, _sending: true, _failed: false } : m)))

    let saved: MessageWithDetails | null
    try {
      saved = await sendMessageRow({
        id: tempId,
        conversation_id: conversationId,
        sender_id: userId,
        content: pending.content,
        image_url: pending.imageUrl,
        reply_to_id: pending.replyTo?.id ?? null,
        mentions: pending.mentions,
      })
    } catch (e) {
      if (gen !== generation.current) return false
      if (isObjectionableError(e) || isBlockedByRecipientError(e)) {
        // Retrying can't help: take it out of the list and say why.
        pendingSends.current.delete(tempId)
        setMessages(prev => prev.filter(m => m.id !== tempId))
        chatAlert('Message not sent', failedWriteMessage(e))
        return false
      }
      console.error('[useMessages] send error:', (e as { message?: string })?.message)
      setMessages(prev => prev.map(m => (m.id === tempId ? { ...m, _sending: false, _failed: true } : m)))
      return false
    }
    if (gen !== generation.current) return true
    pendingSends.current.delete(tempId)
    if (!saved) {
      // An earlier attempt landed but can't be read back: it is sent, so only drop the spinner.
      setMessages(prev => prev.map(m => (m.id === tempId ? { ...m, _sending: false, _failed: false } : m)))
      return true
    }
    const confirmed: MessageWithDetails = { ...saved, reply_to: pending.replyTo }
    rememberProfile(confirmed.profiles)
    setMessages(prev => confirmSent(prev, tempId, confirmed))
    applyOwnMessageToConversations(userId, confirmed, confirmed.profiles)
    return true
  }, [conversationId, userId, setMessages])

  /** Resolves `true` once the server has the message; `false` leaves a "Tap to retry" row. */
  const sendMessage = useCallback(async (
    content: string | null,
    imageUrl: string | null = null,
    replyTo: MessageWithDetails | null = null,
    mentions: string[] = [],
  ): Promise<boolean> => {
    if (!userId) return false
    // The optimistic row's id is the real one (see newMessageId).
    const tempId = newMessageId()
    const replySnapshot = replyTo ? replySnapshotOf(replyTo) : null
    pendingSends.current.set(tempId, { content: content || null, imageUrl, replyTo: replySnapshot, mentions })
    const tempMessage: MessageWithDetails = {
      id: tempId,
      conversation_id: conversationId,
      sender_id: userId,
      content: content || null,
      image_url: imageUrl,
      event_id: null,
      reply_to_id: replyTo?.id ?? null,
      created_at: new Date().toISOString(),
      deleted_at: null,
      edited_at: null,
      profiles: getQueryData<SenderProfile>(profileBriefKey(userId)) ?? null,
      message_reactions: [],
      reply_to: replySnapshot,
      _sending: true,
    }
    setMessages(prev => [tempMessage, ...prev])
    return insertPending(tempId)
  }, [conversationId, userId, setMessages, insertPending])

  const retryMessage = useCallback((tempId: string) => insertPending(tempId), [insertPending])

  // ── Edit / delete (useMutation: rollback + Alert on failure) ──────────────
  const edit = useMutation(
    async ({ id, content, editedAt }: { id: string; content: string; editedAt: string }) => {
      await editMessageText(id, content, editedAt)
      // mutate() resolves undefined on failure, so success must return a value.
      return true
    },
    {
      onMutate: ({ id, content, editedAt }) => {
        const before = messagesRef.current.find(m => m.id === id)
        setMessages(prev => prev.map(m => (m.id === id ? { ...m, content, edited_at: editedAt } : m)))
        if (!before) return
        return () => setMessages(prev => prev.map(m => (m.id === id ? { ...m, content: before.content, edited_at: before.edited_at } : m)))
      },
      onError: () => chatAlert("Couldn't edit message", NETWORK_ERROR_MESSAGE),
    },
  )
  const editMutate = edit.mutate
  /** Resolves `true` on success; on failure the bubble is rolled back and an Alert shown. */
  const editMessage = useCallback(async (messageId: string, newContent: string) => {
    const r = await editMutate({ id: messageId, content: newContent, editedAt: new Date().toISOString() })
    return r !== undefined
  }, [editMutate])

  const remove = useMutation(
    async ({ id, deletedAt }: { id: string; deletedAt: string }) => {
      await markMessageDeleted(id, deletedAt)
      return true
    },
    {
      onMutate: ({ id, deletedAt }) => {
        const before = messagesRef.current.find(m => m.id === id)
        setMessages(prev => prev.map(m => (m.id === id ? { ...m, deleted_at: deletedAt } : m)))
        if (!before) return
        return () => setMessages(prev => prev.map(m => (m.id === id ? { ...m, deleted_at: before.deleted_at } : m)))
      },
      onError: () => chatAlert("Couldn't delete message", NETWORK_ERROR_MESSAGE),
    },
  )
  const removeMutate = remove.mutate
  const deleteMessage = useCallback(async (messageId: string) => {
    const r = await removeMutate({ id: messageId, deletedAt: new Date().toISOString() })
    return r !== undefined
  }, [removeMutate])

  // ── Reactions (optimistic; not useMutation — taps on different messages must not block each other) ──
  const toggleReaction = useCallback(async (messageId: string, emoji: string) => {
    if (!userId) return
    const existing = messagesRef.current
      .find(m => m.id === messageId)
      ?.message_reactions.find(r => r.user_id === userId && r.emoji === emoji)
    const reaction = { message_id: messageId, user_id: userId, emoji, created_at: new Date().toISOString() }
    const add = () => setMessages(prev => applyReactionChange(prev, { eventType: 'INSERT', new: reaction }))
    const drop = () => setMessages(prev => applyReactionChange(prev, { eventType: 'DELETE', old: reaction }))

    if (existing) {
      drop()
      try {
        await removeReaction(messageId, userId, emoji)
      } catch {
        add()
        chatAlert("Couldn't remove reaction", NETWORK_ERROR_MESSAGE)
      }
    } else {
      add()
      try {
        await addReaction(messageId, userId, emoji)
      } catch {
        drop()
        chatAlert("Couldn't add reaction", NETWORK_ERROR_MESSAGE)
      }
    }
  }, [userId, setMessages])

  /** Upload a picked image; resolves to its object path, or `null` on failure (the caller must not send without it). */
  const uploadImage = useCallback(async (uri: string): Promise<string | null> => {
    if (!userId) return null
    try {
      const response = await fetch(uri)
      const blob = await response.blob()

      const mimeType = blob.type || 'image/jpeg'

      // Unguessable name: the bucket is private, but don't make paths enumerable either.
      const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${imageExtension(uri, mimeType)}`
      await uploadChatImage(path, blob, mimeType)
      // The object path, not a URL: the bucket is private and viewers get
      // short-lived signed URLs (useChatImageUrl).
      return path
    } catch (e) {
      console.error('[uploadImage] failed:', (e as Error)?.message)
      return null
    }
  }, [userId])

  return {
    messages, loading, error, hasMore, loadMore, refresh,
    sendMessage, retryMessage, deleteMessage, editMessage, toggleReaction, uploadImage,
  }
}
