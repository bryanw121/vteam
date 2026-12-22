import React from 'react'
import { act, fireEvent, render } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { __resetQueryCache } from '../lib/query'
import { __resetConversationsStore } from '../hooks/useConversations'
import ChatRoomScreen from '../app/(app)/chat/[id]'

/**
 * Typing in a chat redraws the composer, never the messages (Dec 21 2026: each letter redrew every
 * message on screen, 27 bubbles and about 12 ms of a desktop's time in a chat of 40). The real screen,
 * messages hook and composer, with both message lists: a prop that changes on every render
 * (`onRefresh={() => …}`) brings it back and fails here.
 */

let mockBubbles = 0
jest.mock('../components/MessageBubble', () => {
  const { Text } = jest.requireActual('react-native')
  return { MessageBubble: ({ message }: { message: { content: string } }) => { mockBubbles++; return <Text>{message.content}</Text> } }
})
let mockWebList = false
jest.mock('../components/ChatMessageList', () => {
  const native = jest.requireActual('../components/ChatMessageList')
  const web = jest.requireActual('../components/ChatMessageListWeb')
  return { ChatMessageList: (p: object) => { const L = mockWebList ? web.ChatMessageList : native.ChatMessageList; return <L {...p} /> } }
})
// The web one wraps the list; the native one draws no children.
jest.mock('../components/RefreshControl', () => ({ RefreshControl: ({ children }: { children?: React.ReactNode }) => children ?? null }))
jest.mock('react-virtuoso', () => {
  const { View } = jest.requireActual('react-native')
  const mockReact = jest.requireActual('react')
  return {
    // Draws every row again whenever it renders, as the real one does for the rows on screen.
    Virtuoso: ({ data, itemContent }: { data: { id: string }[]; itemContent: (i: number, m: { id: string }) => React.ReactNode }) => (
      <View>{data.map((m, i) => <mockReact.Fragment key={m.id}>{itemContent(i, m)}</mockReact.Fragment>)}</View>
    ),
  }
})
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), replace: jest.fn() }
  return { useLocalSearchParams: () => ({ id: 'c1' }), useRouter: () => router, useFocusEffect: () => {}, Stack: { Screen: () => null } }
})
jest.mock('../contexts/session', () => ({ useSession: () => ({ session: null, userId: 'me', isGuest: false, loading: false }) }))
jest.mock('../lib/realtime', () => ({ useRealtimeChannel: () => {} }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../lib/sentry', () => ({ Sentry: { captureException: jest.fn(), addBreadcrumb: jest.fn() } }))
jest.mock('../lib/openTab', () => ({ openTab: jest.fn() }))
jest.mock('../lib/backNav', () => ({ navigateBack: jest.fn() }))
jest.mock('../components/ReportSheet', () => ({ ReportSheet: () => null }))
jest.mock('../components/ReactionPicker', () => ({ ReactionPicker: () => null }))
jest.mock('../components/chat/ChatRoomHeader', () => ({ ChatRoomHeader: () => null }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('../lib/supabase', () => {
  const them = { id: 'them', username: 'jexy', first_name: 'Jex', last_name: null, avatar_url: null, selected_border: null }
  const messages = Array.from({ length: 12 }, (_, i) => ({
    id: `m${i}`, conversation_id: 'c1', sender_id: i % 3 ? 'them' : 'me', content: `hello ${i}`, image_url: null, event_id: null, reply_to_id: null,
    created_at: new Date(Date.UTC(2026, 9, 24, 19, 30 - i)).toISOString(), deleted_at: null, edited_at: null, profiles: them, message_reactions: [], reply_to: null,
  }))
  const chain = (table: string): unknown => new Proxy({}, {
    get: (_t, prop) => prop === 'then'
      ? (ok: (r: unknown) => unknown) => Promise.resolve({ data: table === 'messages' ? messages : [], error: null }).then(ok)
      : () => chain(table),
  })
  const conv = { conversation_id: 'c1', type: 'dm', club_id: null, other_user_id: 'them', other_user_username: 'jexy', other_user_first_name: 'Jex', other_user_last_name: null, unread_count: 0, last_message_at: '2026-10-24T19:30:00Z' }
  return { supabase: { from: chain, rpc: async (name: string) => ({ data: name === 'get_my_conversations' ? [conv] : null, error: null }) } }
})

const settle = () => act(async () => { for (let i = 0; i < 40; i++) await Promise.resolve() })

beforeEach(() => {
  jest.useFakeTimers()
  __resetQueryCache()
  __resetConversationsStore()
  mockBubbles = 0
  // The web list waits two frames before it shows itself.
  global.requestAnimationFrame = ((cb: FrameRequestCallback) => setTimeout(() => cb(0), 16)) as unknown as typeof requestAnimationFrame
})
afterEach(() => { jest.useRealTimers() })

for (const surface of ['phone apps', 'web'] as const) {
  it(`typing 5 letters draws no message again (${surface})`, async () => {
    mockWebList = surface === 'web'
    const r = render(<ChatRoomScreen />)
    const composer = () => r.getByPlaceholderText(/^Message/)
    await settle()
    act(() => { jest.advanceTimersByTime(3000) })
    await settle()
    expect(r.getByText('hello 3')).toBeTruthy()
    expect(mockBubbles).toBeGreaterThan(0)

    mockBubbles = 0
    for (const text of ['h', 'he', 'hel', 'hell', 'hello']) {
      fireEvent.changeText(composer(), text)
      act(() => { jest.advanceTimersByTime(50) })
    }
    await settle()
    expect(composer().props.value).toBe('hello')
    expect(mockBubbles).toBe(0)
    r.unmount()
  })
}

it('runs as a phone app in jest, so both lists above are real', () => { expect(Platform.OS).toBe('ios') })
