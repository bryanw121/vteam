import React, { useEffect } from 'react'
import { act, render } from '@testing-library/react-native'
import { __resetQueryCache, getQueryData, setQueryData } from '../lib/query'
import {
  __resetConversationsStore, conversationsKey, markAllConversationsRead, markConversationRead, MARK_READ_RETRY_MS, profileBriefKey,
} from '../hooks/useConversations'
import { fetchConversationRow, fetchConversations } from '../hooks/chat/api'
import { ensureSenderProfile, useMessages } from '../hooks/useMessages'
import { silencesKey, useSilencedUsers } from '../hooks/useSilencedUsers'
import { __resetChatImageCache, useChatImageUrl } from '../hooks/useChatImageUrl'
import { useOpenDm } from '../hooks/useOpenDm'
import { chatGameKey, useChatGame } from '../hooks/chat/useChatGame'
import { useClubMentionables } from '../hooks/chat/useClubMentionables'
import { useSendGame } from '../hooks/chat/useSendGame'
import type { RealtimeBinding } from '../lib/realtime'
import type { ChatSilenceWithProfile, ConversationRow, MessageWithDetails, SendFace } from '../types'

/**
 * Characterization tests for every chat Supabase call (refactor 7/12, ideas/refactor-plan.md): the
 * list, read marks, a room's messages, sending, editing, reactions, images, blocked people, direct
 * messages and games sent in chat. The exact chain each one sends and what happens on a
 * `{ error }`, pinned before the calls move into hooks/chat api.ts. The move must keep every
 * assertion unchanged.
 */

jest.mock('expo-router', () => {
  const push = jest.fn()
  return { useFocusEffect: () => {}, useRouter: () => ({ push }) }
})
jest.mock('../lib/sentry', () => ({ Sentry: { captureException: jest.fn() } }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../lib/appBadge', () => ({ clearReadPushes: jest.fn(() => Promise.resolve()) }))
const mockBindings = new Map<string | null, RealtimeBinding[]>()
jest.mock('../lib/realtime', () => ({ useRealtimeChannel: (topic: string | null, b: RealtimeBinding[]) => { mockBindings.set(topic, b) } }))
jest.mock('../hooks/useRequireSignIn', () => ({ useRequireSignIn: () => () => true }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'u1', isGuest: false, loading: false }) }))
jest.mock('../lib/toast', () => ({
  ...jest.requireActual('../lib/toast'),
  toast: { show: jest.fn(), error: jest.fn() },
}))

type Result = { data?: unknown; error?: { message: string; code?: string } | null }
let mockCalls: string[]
/** Answers by table, RPC or bucket name, in order; anything else gets `{ data: null, error: null }`. */
let mockQueued: Record<string, Result[]>
const mockTake = (name: string): Result => (mockQueued[name] ?? []).shift() ?? { data: null, error: null }

function mockChain(table: string): unknown {
  const proxy: unknown = new Proxy({}, {
    get(_t, prop: string) {
      if (prop === 'then') {
        return (resolve: (v: Result) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve(mockTake(table)).then(resolve, reject)
      }
      return (...args: unknown[]) => {
        mockCalls.push(`${table}.${prop}(${args.map(a => JSON.stringify(a)).join(', ')})`)
        return proxy
      }
    },
  })
  return proxy
}

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => mockChain(table),
    rpc: (name: string, args: unknown) => {
      mockCalls.push(`rpc:${name}(${JSON.stringify(args) ?? ''})`)
      return Promise.resolve(mockTake(name))
    },
    storage: { from: (bucket: string) => mockChain(`bucket:${bucket}`) },
  },
}))

const { toast } = jest.requireMock('../lib/toast') as { toast: { show: jest.Mock; error: jest.Mock } }
const { track } = jest.requireMock('../lib/analytics') as { track: jest.Mock }
const { Sentry } = jest.requireMock('../lib/sentry') as { Sentry: { captureException: jest.Mock } }
const { useRouter } = jest.requireMock('expo-router') as { useRouter: () => { push: jest.Mock } }
const ERR = { message: 'nope', code: '42501' }

beforeEach(() => {
  __resetQueryCache()
  __resetConversationsStore()
  __resetChatImageCache()
  mockCalls = []
  mockQueued = {}
  jest.clearAllMocks()
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  __resetConversationsStore()
  jest.useRealTimers()
  jest.restoreAllMocks()
})

/** Renders a hook once and hands back its latest value. */
function hookOf<T>(use: () => T): { current: T } {
  const ref = { current: undefined as unknown as T }
  function Harness() {
    const v = use()
    ref.current = v
    useEffect(() => { ref.current = v })
    return null
  }
  render(<Harness />)
  return ref
}
const settle = () => act(async () => { for (let i = 0; i < 25; i++) await Promise.resolve() })
/** Ids and times made on the device, blanked; runs of spaces in a select collapsed. */
const plain = (calls: string[]) => calls.map(c => c
  .replace(/"\d{4}-\d\d-\d\dT[\d:.]+Z"/g, '"<now>"')
  .replace(/"[0-9a-f]{8}-[0-9a-f-]{27}"/g, '"<id>"')
  .replace(/(\\n|\s)+/g, ' '))
const on = (name: string) => plain(mockCalls).filter(c => c.startsWith(`${name}.`) || c.startsWith(`rpc:${name}(`))

const BRIEF = 'id, username, first_name, last_name, avatar_url, selected_border'
const MESSAGE = ` id, conversation_id, sender_id, content, image_url, event_id, reply_to_id, created_at, deleted_at, edited_at, profiles!messages_sender_id_fkey (${BRIEF}), message_reactions (message_id, user_id, emoji, created_at) `
const REPLY = 'id, content, image_url, deleted_at, profiles!messages_sender_id_fkey (id, username, first_name, last_name)'
const ana = { id: 'u2', username: 'ana', first_name: 'Ana', last_name: 'Ruiz', avatar_url: null, selected_border: null }
const row = (id: string, over: Partial<MessageWithDetails> = {}) => ({
  id, conversation_id: 'c1', sender_id: 'u2', content: id, image_url: null, event_id: null, reply_to_id: null,
  created_at: '2030-01-01T00:00:00Z', deleted_at: null, edited_at: null, profiles: ana, message_reactions: [], ...over,
}) as MessageWithDetails
const conv = (id: string, unread = 0, at = '2030-01-01T00:00:00Z') => ({ conversation_id: id, unread_count: unread, last_message_at: at, created_at: at }) as unknown as ConversationRow

describe('the chat list and read marks', () => {
  it('reads the list in one call, counts as numbers, newest first; a refusal throws', async () => {
    mockQueued = { get_my_conversations: [
      { data: [{ ...conv('old'), unread_count: '2' }, { ...conv('new', 0, '2030-02-01T00:00:00Z'), unread_count: null }] },
      { data: null },
      { error: ERR },
    ] }
    expect((await fetchConversations()).map(c => [c.conversation_id, c.unread_count])).toEqual([['new', 0], ['old', 2]])
    expect(await fetchConversations()).toEqual([])
    await expect(fetchConversations()).rejects.toBe(ERR)
    expect(mockCalls).toEqual(Array(3).fill('rpc:get_my_conversations()'))
  })

  it('marks one chat read by id, and tries a refusal again twice before reporting it', async () => {
    jest.useFakeTimers()
    mockQueued = { mark_conversation_read: [{ error: ERR }, { error: ERR }, { error: ERR }] }
    markConversationRead('u1', 'c1')
    for (const ms of MARK_READ_RETRY_MS) await act(async () => { await jest.advanceTimersByTimeAsync(ms) })
    expect(mockCalls).toEqual(Array(3).fill('rpc:mark_conversation_read({"p_conversation_id":"c1"})'))
    expect(Sentry.captureException).toHaveBeenCalledTimes(1)
    expect((Sentry.captureException.mock.calls[0][0] as Error).message).toBe('mark_conversation_read: nope')
  })

  it('marks all read in one call, says how many, and throws a refusal', async () => {
    setQueryData(conversationsKey('u1'), [conv('a', 2), conv('b')])
    mockQueued = { mark_all_conversations_read: [{ data: '1' }, { data: null }, { error: ERR }] }
    expect(await markAllConversationsRead('u1')).toBe(1)
    expect(getQueryData<ConversationRow[]>(conversationsKey('u1'))?.map(c => c.unread_count)).toEqual([0, 0])
    expect(await markAllConversationsRead('u1')).toBe(0)
    await expect(markAllConversationsRead('u1')).rejects.toBe(ERR)
    expect(mockCalls).toEqual(Array(3).fill('rpc:mark_all_conversations_read()'))
  })
})

describe('one chat\'s header row', () => {
  const member = (id: string, profiles: unknown = null) => ({ user_id: id, last_read_at: id === 'u1' ? 'mine' : 'theirs', profiles })
  it('is one read by id; a direct message names the other person', async () => {
    mockQueued = { conversations: [{ data: { id: 'c1', type: 'dm', club_id: null, created_at: 'x', clubs: null, conversation_members: [member('u1'), member('u2', [ana])] } }] }
    expect(await fetchConversationRow('c1', 'u1')).toEqual({
      conversation_id: 'c1', type: 'dm', club_id: null, created_at: 'x',
      last_message_id: null, last_message_content: null, last_message_image_url: null, last_message_at: null, last_message_deleted_at: null,
      last_sender_id: null, last_sender_username: null, last_sender_first_name: null, last_sender_last_name: null, unread_count: 0,
      other_user_id: 'u2', other_user_username: 'ana', other_user_first_name: 'Ana', other_user_last_name: 'Ruiz',
      other_user_avatar_url: null, other_user_selected_border: null, club_name: null, club_avatar_url: null, my_last_read_at: 'mine',
    })
    expect(plain(mockCalls)).toEqual([
      `conversations.select(" id, type, club_id, created_at, clubs!conversations_club_id_fkey (name, avatar_url), conversation_members!conversation_members_conversation_id_fkey ( user_id, last_read_at, profiles!conversation_members_user_id_fkey (${BRIEF}) ) ")`,
      'conversations.eq("id", "c1")', 'conversations.maybeSingle()',
    ])
  })

  it('a club chat names the club and nobody; a deleted person keeps their id; none is null; a refusal throws', async () => {
    mockQueued = { conversations: [
      { data: { id: 'c2', type: 'club', club_id: 'k', created_at: 'x', clubs: [{ name: 'Aces', avatar_url: 'a.png' }], conversation_members: [member('u2', ana)] } },
      { data: { id: 'c3', type: 'dm', club_id: null, created_at: 'x', clubs: null, conversation_members: [member('u1'), member('u9')] } },
      { data: null },
      { error: ERR },
    ] }
    expect(await fetchConversationRow('c2', 'u1')).toMatchObject({ club_name: 'Aces', club_avatar_url: 'a.png', other_user_id: null, my_last_read_at: null })
    expect(await fetchConversationRow('c3', 'u1')).toMatchObject({ other_user_id: 'u9', other_user_username: null })
    expect(await fetchConversationRow('c4', 'u1')).toBeNull()
    await expect(fetchConversationRow('c5', 'u1')).rejects.toBe(ERR)
  })
})

describe('a room\'s messages', () => {
  const page = (n: number) => Array.from({ length: n }, (_, i) => row(`m${i}`, { created_at: new Date(Date.UTC(2030, 0, 1) - i * 1000).toISOString() }))
  async function room(first: Result = { data: [] }) {
    mockQueued = { messages: [first] }
    const h = hookOf(() => useMessages('c1'))
    await settle()
    const opening = plain(mockCalls)
    mockCalls = []
    return { h, opening }
  }

  it('reads the newest 40 with each game and the viewer\'s place in it, and keeps both', async () => {
    const game = { id: 'g1', title: 'Open gym', event_attendees_attending: [{ count: 7 }], my: [{ status: 'waitlisted', user_id: 'u1' }] }
    const { h, opening } = await room({ data: [{ ...row('m1', { event_id: 'g1' }), game }, { ...row('m2'), game: null }] })
    expect(opening).toHaveLength(5)
    expect(opening[0].startsWith(`messages.select("${MESSAGE}, game:events(`)).toBe(true)
    expect(opening[0].endsWith('my:event_attendees(status, user_id))")')).toBe(true)
    expect(opening.slice(1)).toEqual([
      'messages.eq("conversation_id", "c1")', 'messages.order("created_at", {"ascending":false})', 'messages.limit(40)', 'messages.eq("game.my.user_id", "u1")',
    ])
    expect(h.current.messages.map(m => [m.id, 'game' in m])).toEqual([['m1', false], ['m2', false]])
    expect(h.current.hasMore).toBe(false)
    expect(getQueryData(chatGameKey('g1', 'u1'))).toEqual({ id: 'g1', title: 'Open gym', attending: 7, my_status: 'waitlisted' })
    expect(getQueryData(profileBriefKey('u2'))).toEqual(ana)
  })

  it('a refused first page shows the server\'s words', async () => {
    const { h } = await room({ error: ERR })
    expect(h.current.error?.message).toBe('nope')
    expect(h.current.loading).toBe(false)
  })

  it('older messages are read before the oldest one shown; a refusal keeps what is there', async () => {
    const first = page(40)
    const { h } = await room({ data: first })
    expect(h.current.hasMore).toBe(true)
    mockQueued = { messages: [{ error: ERR }, { data: [row('older')] }] }
    await act(async () => { await h.current.loadMore() })
    expect(h.current.messages).toHaveLength(40)
    expect(h.current.error).toBeNull()
    mockCalls = []
    await act(async () => { await h.current.loadMore() })
    expect(mockCalls).toContain(`messages.lt("created_at", ${JSON.stringify(first[39].created_at)})`)
    expect(h.current.messages).toHaveLength(41)
    expect(h.current.hasMore).toBe(false)
  })

  it('quotes of messages not on the page come in one read; a refusal leaves them empty', async () => {
    const snap = { id: 'q1', content: 'quoted', image_url: null, deleted_at: null, profiles: ana }
    mockQueued = { messages: [
      { data: [row('a', { reply_to_id: 'q1' }), row('b', { reply_to_id: 'q2' }), row('c', { reply_to_id: 'q1' }), row('d', { reply_to_id: 'a' })] },
      { data: [snap] },
    ] }
    const h = hookOf(() => useMessages('c1'))
    await settle()
    expect(on('messages').slice(5)).toEqual([`messages.select("${REPLY}")`, 'messages.in("id", ["q1","q2"])'])
    expect(h.current.messages.map(m => m.reply_to?.id ?? null)).toEqual(['q1', null, 'q1', 'a'])
    mockQueued = { messages: [{ data: [row('a', { reply_to_id: 'q1' })] }, { error: ERR }] }
    const other = hookOf(() => useMessages('c1'))
    await settle()
    expect(other.current.messages.map(m => m.reply_to ?? null)).toEqual([null])
    expect(other.current.error).toBeNull()
  })

  it('a live message quoting an older one reads that one by id', async () => {
    const { h } = await room({ data: [row('m1')] })
    const insert = [...mockBindings.values()].flat().find(b => b.table === 'messages' && b.event === 'INSERT')!
    const live = { ...row('m2', { reply_to_id: 'q1', created_at: '2030-01-02T00:00:00Z' }) }
    mockQueued = { messages: [{ data: { id: 'q1', content: 'quoted' } }] }
    await act(async () => { insert.handler({ eventType: 'INSERT', new: live, old: {} } as never) })
    await settle()
    expect(on('messages')).toEqual([`messages.select("${REPLY}")`, 'messages.eq("id", "q1")', 'messages.maybeSingle()'])
    expect(h.current.messages[0].reply_to).toEqual({ id: 'q1', content: 'quoted' })
  })

  it('an unknown sender is read once for everyone asking, and nobody on a refusal', async () => {
    mockQueued = { profiles: [{ data: ana }, { error: ERR }] }
    expect(await Promise.all([ensureSenderProfile('u2'), ensureSenderProfile('u2')])).toEqual([ana, ana])
    expect(await ensureSenderProfile('u2')).toEqual(ana)
    expect(mockCalls).toEqual([`profiles.select("${BRIEF}")`, 'profiles.eq("id", "u2")', 'profiles.maybeSingle()'])
    expect(await ensureSenderProfile('u3')).toBeNull()
    expect(getQueryData(profileBriefKey('u3'))).toBeUndefined()
  })

  it('sending inserts the whole row with its own id and reads it back', async () => {
    const { h } = await room({ data: [row('m1')] })
    mockQueued = { messages: [{ data: row('sent', { sender_id: 'u1' }) }] }
    let ok: boolean | undefined
    await act(async () => { ok = await h.current.sendMessage('hi @ana', 'u1/a.png', row('m1'), ['u2']) })
    expect(ok).toBe(true)
    expect(plain(mockCalls)).toEqual([
      'messages.insert({"id":"<id>","conversation_id":"c1","sender_id":"u1","content":"hi @ana","image_url":"u1/a.png","reply_to_id":"m1","mentions":["u2"]})',
      `messages.select("${MESSAGE}")`, 'messages.single()',
    ])
    expect(h.current.messages[0]).toMatchObject({ id: 'sent', reply_to: { id: 'm1' } })
  })

  it('an empty text goes as null', async () => {
    const { h } = await room()
    mockQueued = { messages: [{ data: row('sent', { sender_id: 'u1' }) }] }
    await act(async () => { await h.current.sendMessage('', 'u1/a.png') })
    expect(plain(mockCalls)[0]).toBe('messages.insert({"id":"<id>","conversation_id":"c1","sender_id":"u1","content":null,"image_url":"u1/a.png","reply_to_id":null,"mentions":[]})')
  })

  it('a duplicate id means it was sent: the saved row is read, and a missing one still counts', async () => {
    const { h } = await room()
    mockQueued = { messages: [{ error: { message: 'dup', code: '23505' } }, { data: row('sent', { sender_id: 'u1' }) }] }
    let ok: boolean | undefined
    await act(async () => { ok = await h.current.sendMessage('hi') })
    expect(ok).toBe(true)
    expect(plain(mockCalls).slice(3)).toEqual([`messages.select("${MESSAGE}")`, 'messages.eq("id", "<id>")', 'messages.maybeSingle()'])

    mockQueued = { messages: [{ error: { message: 'dup', code: '23505' } }, { error: ERR }] }
    await act(async () => { ok = await h.current.sendMessage('again') })
    expect(ok).toBe(true)
    expect(h.current.messages[0]).toMatchObject({ content: 'again', _sending: false, _failed: false })
  })

  it('a refusal keeps the message to retry; a blocked or objectionable one is taken out and said', async () => {
    const { h } = await room()
    let ok: boolean | undefined
    mockQueued = { messages: [{ error: ERR }] }
    await act(async () => { ok = await h.current.sendMessage('one') })
    expect(ok).toBe(false)
    expect(h.current.messages[0]).toMatchObject({ content: 'one', _failed: true })
    for (const message of ['objectionable_content', 'blocked_by_recipient']) {
      mockQueued = { messages: [{ error: { message, code: message === 'objectionable_content' ? 'PT422' : 'PT403' } }] }
      await act(async () => { ok = await h.current.sendMessage('two') })
      expect(ok).toBe(false)
      expect(h.current.messages.map(m => m.content)).toEqual(['one'])
    }
  })

  it('edit and delete write one column by id, and put it back when refused or when no row changed', async () => {
    const { h } = await room({ data: [row('m1')] })
    let ok: boolean | undefined
    mockQueued = { messages: [{ data: [{ id: 'm1' }] }, { data: [] }, { error: ERR }] }
    await act(async () => { ok = await h.current.editMessage('m1', 'new') })
    expect(ok).toBe(true)
    expect(plain(mockCalls)).toEqual(['messages.update({"content":"new","edited_at":"<now>"})', 'messages.eq("id", "m1")', 'messages.select("id")'])
    for (let i = 0; i < 2; i++) {
      await act(async () => { ok = await h.current.editMessage('m1', 'newer') })
      expect(ok).toBe(false)
      expect(h.current.messages[0].content).toBe('new')
    }

    mockCalls = []
    mockQueued = { messages: [{ data: [] }, { error: ERR }, { data: [{ id: 'm1' }] }] }
    for (let i = 0; i < 2; i++) {
      await act(async () => { ok = await h.current.deleteMessage('m1') })
      expect(ok).toBe(false)
      expect(h.current.messages[0].deleted_at).toBeNull()
    }
    await act(async () => { ok = await h.current.deleteMessage('m1') })
    expect(ok).toBe(true)
    expect(plain(mockCalls).slice(0, 3)).toEqual(['messages.update({"deleted_at":"<now>"})', 'messages.eq("id", "m1")', 'messages.select("id")'])
    expect(h.current.messages[0].deleted_at).toBeTruthy()
  })

  it('a reaction is one insert, taking it back one delete; refusals are undone, a repeat is not', async () => {
    const { h } = await room({ data: [row('m1')] })
    const emojis = () => h.current.messages[0].message_reactions.map(r => r.emoji)
    const tap = () => act(async () => { await h.current.toggleReaction('m1', '🔥') })
    mockQueued = { message_reactions: [{ error: ERR }, { error: { message: 'dup', code: '23505' } }, { error: ERR }, {}] }
    await tap()
    expect(emojis()).toEqual([])
    await tap()
    expect(emojis()).toEqual(['🔥'])
    expect(mockCalls).toEqual(Array(2).fill('message_reactions.insert({"message_id":"m1","user_id":"u1","emoji":"🔥"})'))
    mockCalls = []
    await tap()
    expect(emojis()).toEqual(['🔥'])
    await tap()
    expect(emojis()).toEqual([])
    const del = ['message_reactions.delete()', 'message_reactions.eq("message_id", "m1")', 'message_reactions.eq("user_id", "u1")', 'message_reactions.eq("emoji", "🔥")']
    expect(mockCalls).toEqual([...del, ...del])
  })

  it('a picture goes to the private bucket under the player\'s id; a refusal gives null', async () => {
    const { h } = await room()
    const realFetch = global.fetch
    global.fetch = jest.fn(async () => ({ blob: async () => ({ type: 'image/png' }) })) as unknown as typeof fetch
    try {
      mockQueued = { 'bucket:chat-images': [{ data: {} }, { error: ERR }] }
      const path = await h.current.uploadImage('blob:x')
      expect(path).toMatch(/^u1\/\d+-[a-z0-9]+\.png$/)
      expect(mockCalls).toEqual([`bucket:chat-images.upload(${JSON.stringify(path)}, {"type":"image/png"}, {"contentType":"image/png"})`])
      expect(await h.current.uploadImage('file:///a/b.HEIC?x=1')).toBeNull()
      expect(mockCalls[1]).toMatch(/\.heic"/)
    } finally {
      global.fetch = realFetch
    }
  })
})

describe('pictures in chat', () => {
  it('signs a path once, shares it, and shows nothing when refused', async () => {
    mockQueued = { 'bucket:chat-images': [{ data: { signedUrl: 'https://signed/a' } }, { error: ERR }] }
    const a = hookOf(() => useChatImageUrl('u2/a.png'))
    const b = hookOf(() => useChatImageUrl('u2/a.png'))
    await settle()
    expect([a.current, b.current]).toEqual(['https://signed/a', 'https://signed/a'])
    expect(mockCalls).toEqual(['bucket:chat-images.createSignedUrl("u2/a.png", 3600)'])
    const c = hookOf(() => useChatImageUrl('u2/c.png'))
    await settle()
    expect(c.current).toBeNull()
  })
})

describe('blocked people', () => {
  const KEY = silencesKey('u1')
  const ids = () => getQueryData<ChatSilenceWithProfile[]>(KEY)?.map(e => e.silenced_user_id)

  it('reads the player\'s own list, newest first, one profile each', async () => {
    mockQueued = { chat_silences: [{ data: [{ silenced_user_id: 'u2', created_at: 'x', profiles: [ana] }, { silenced_user_id: 'u3', created_at: 'x', profiles: [] }] }] }
    const h = hookOf(() => useSilencedUsers())
    await settle()
    expect(plain(mockCalls)).toEqual([
      'chat_silences.select(" silenced_user_id, created_at, profiles!chat_silences_silenced_user_id_fkey ( id, username, first_name, last_name, avatar_url ) ")',
      'chat_silences.eq("user_id", "u1")', 'chat_silences.order("created_at", {"ascending":false})',
    ])
    expect(h.current.entries).toEqual([
      { silenced_user_id: 'u2', created_at: 'x', profiles: ana }, { silenced_user_id: 'u3', created_at: 'x', profiles: null },
    ])
  })

  it('block inserts, unblock deletes by both ids, and a refusal puts the list back', async () => {
    mockQueued = { chat_silences: [{ data: [] }] }
    const h = hookOf(() => useSilencedUsers())
    await settle()
    mockCalls = []
    // The list is read again after a refusal: refuse that too, so what shows is the undo.
    mockQueued = { chat_silences: [{ error: ERR }, { error: ERR }] }
    await act(async () => { await h.current.silenceUser('u2') })
    expect(mockCalls[0]).toBe('chat_silences.insert({"user_id":"u1","silenced_user_id":"u2"})')
    expect(ids()).toEqual([])

    act(() => setQueryData(KEY, [{ silenced_user_id: 'u2', created_at: 'x', profiles: null }]))
    mockCalls = []
    mockQueued = { chat_silences: [{ error: ERR }, { error: ERR }] }
    await act(async () => { await h.current.unsilenceUser('u2') })
    expect(mockCalls.slice(0, 3)).toEqual(['chat_silences.delete()', 'chat_silences.eq("user_id", "u1")', 'chat_silences.eq("silenced_user_id", "u2")'])
    expect(ids()).toEqual(['u2'])
  })
})

describe('direct messages', () => {
  it('opens the chat the server finds or makes; nothing opens on a refusal or an empty answer', async () => {
    const h = hookOf(() => useOpenDm())
    mockQueued = { find_or_create_dm: [{ data: 'c9' }, { error: ERR }, { data: null }] }
    for (let i = 0; i < 3; i++) await act(async () => { await h.current.openDm('u2') })
    expect(mockCalls).toEqual(Array(3).fill('rpc:find_or_create_dm({"other_user_id":"u2"})'))
    expect(useRouter().push).toHaveBeenCalledTimes(1)
  })

  it('sends one message without opening the chat', async () => {
    const h = hookOf(() => useOpenDm())
    mockQueued = { find_or_create_dm: [{ data: 'c9' }, { data: 'c9' }], messages: [{}, { error: ERR }] }
    let ok: boolean | undefined
    await act(async () => { ok = await h.current.sendDm('u2', 'running late') })
    expect(ok).toBe(true)
    expect(mockCalls).toEqual(['rpc:find_or_create_dm({"other_user_id":"u2"})', 'messages.insert({"conversation_id":"c9","sender_id":"u1","content":"running late"})'])
    await act(async () => { ok = await h.current.sendDm('u2', 'running late') })
    expect(ok).toBe(false)
    expect(useRouter().push).not.toHaveBeenCalled()
  })
})

describe('games and mentions in chat', () => {
  it('a game sent in chat is two reads: its facts and the viewer\'s place', async () => {
    mockQueued = { events: [{ data: { id: 'g1', event_attendees_attending: [{ count: 3 }] } }], event_attendees: [{ data: { status: 'attending' } }] }
    const h = hookOf(() => useChatGame('g1'))
    await settle()
    expect(h.current.game).toEqual({ id: 'g1', attending: 3, my_status: 'attending' })
    expect(on('events').slice(1)).toEqual(['events.eq("id", "g1")', 'events.maybeSingle()'])
    expect(on('event_attendees')).toEqual(['event_attendees.select("status")', 'event_attendees.eq("event_id", "g1")', 'event_attendees.eq("user_id", "u1")', 'event_attendees.maybeSingle()'])
  })

  it('a deleted game is null; a refused game is an error; a refused place only leaves it out', async () => {
    const gone = hookOf(() => useChatGame('g2'))
    await settle()
    expect([gone.current.game, gone.current.error]).toEqual([null, null])
    mockQueued = { events: [{ error: ERR }] }
    const refused = hookOf(() => useChatGame('g3'))
    await settle()
    expect(refused.current.error).toBeTruthy()
    mockQueued = { events: [{ data: { id: 'g4', event_attendees_attending: null } }], event_attendees: [{ error: ERR }] }
    const placeless = hookOf(() => useChatGame('g4'))
    await settle()
    expect(placeless.current.game).toEqual({ id: 'g4', attending: 0, my_status: null })
  })

  it('a club\'s members but the viewer can be mentioned; a refusal offers nobody', async () => {
    mockQueued = { club_members: [{ data: [{ profiles: ana }, { profiles: null }] }, { error: ERR }] }
    const h = hookOf(() => useClubMentionables('k', 'u1'))
    await settle()
    expect(h.current).toEqual([{ id: 'u2', username: 'ana', displayName: 'Ana Ruiz' }])
    expect(mockCalls).toEqual([
      'club_members.select("profiles!club_members_user_id_fkey(id, username, first_name, last_name)")', 'club_members.eq("club_id", "k")', 'club_members.neq("user_id", "u1")',
    ])
    const refused = hookOf(() => useClubMentionables('k2', 'u1'))
    await settle()
    expect(refused.current).toEqual([])
  })

  it('sending a game posts it, then the note, making the chat first when there is none', async () => {
    const h = hookOf(() => useSendGame())
    const to = [{ name: 'Ana', conversationId: 'c1', userId: 'u2' }, { name: 'Bo', conversationId: null, userId: 'u3' }] as unknown as SendFace[]
    mockQueued = { find_or_create_dm: [{ data: 'c2' }] }
    let ok: boolean | undefined
    await act(async () => { ok = await h.current.send({ eventId: 'g1', text: 'Open gym', note: ' come! ', to }) })
    expect(ok).toBe(true)
    expect(on('find_or_create_dm')).toEqual(['rpc:find_or_create_dm({"other_user_id":"u3"})'])
    for (const c of ['c1', 'c2']) {
      expect(on('messages').filter(x => x.includes(`"${c}"`))).toEqual([
        `messages.insert({"id":"<id>","conversation_id":"${c}","sender_id":"u1","content":"Open gym","event_id":"g1"})`,
        `messages.insert({"id":"<id>","conversation_id":"${c}","sender_id":"u1","content":"come!"})`,
      ])
    }
    expect(track).toHaveBeenCalledWith('game_sent', { targets: 2, failed: 0, note: true, new_dms: 1 })
  })

  it('one refused chat does not stop the rest, and is named', async () => {
    const h = hookOf(() => useSendGame())
    const to = [{ name: 'Ana', conversationId: 'c1' }, { name: 'Bo', conversationId: null, userId: 'u3' }] as unknown as SendFace[]
    mockQueued = { find_or_create_dm: [{ error: ERR }] }
    let ok: boolean | undefined
    await act(async () => { ok = await h.current.send({ eventId: 'g1', text: 'Open gym', note: '', to }) })
    expect(ok).toBe(false)
    expect(on('messages')).toHaveLength(1)
    expect(toast.show).toHaveBeenCalledWith(expect.objectContaining({ message: 'Not sent to Bo.', variant: 'error' }))
  })
})
