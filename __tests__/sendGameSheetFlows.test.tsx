/**
 * What the Send to sheet does (refactor 11/12 part 3i, characterization): it opens on the
 * viewer's chats as faces (most recent first, never a silenced player), searches members after
 * two letters and a 250 ms pause, and picking faces swaps the outside row (Copy link, Messages,
 * WhatsApp, More) for a note and Send. Send posts the game into each picked chat (a new DM for
 * someone found by search), then the note as its own message, toasts and closes; a failed chat
 * keeps it open with a Retry toast. Reopening starts fresh. The real sheet runs through the
 * native slot over a mocked api, so moving its state into a hook can't change any of this.
 */
import React from 'react'
import { Linking, Platform, Share } from 'react-native'
import { act, fireEvent, render } from '@testing-library/react-native'
import type { ConversationRow, MemberSearchResult } from '../types'

const mockFindDm = jest.fn()
const mockPost = jest.fn()
const mockSearch = jest.fn()
const mockToast = jest.fn()
const mockTrack = jest.fn()
const mockInvalidate = jest.fn()
let mockUserId: string | null = 'me'
let mockConversations: ConversationRow[] = []
let mockLoading = false
let mockSilenced = new Set<string>()

jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: mockUserId }) }))
jest.mock('../hooks/useConversations', () => ({
  useConversations: () => ({ conversations: mockConversations, loading: mockLoading }),
  conversationsKey: (id: string) => `conversations:${id}`,
}))
jest.mock('../hooks/useSilencedUsers', () => ({ useSilencedUserIds: () => ({ silencedUserIds: mockSilenced }) }))
jest.mock('../hooks/chat/api', () => ({
  findOrCreateDm: (...a: unknown[]) => mockFindDm(...a),
  postMessage: (...a: unknown[]) => mockPost(...a),
}))
jest.mock('../lib/memberSearch', () => ({ searchMembers: (...a: unknown[]) => mockSearch(...a) }))
jest.mock('../lib/toast', () => ({
  ...jest.requireActual('../lib/toast'),
  toast: { show: (...a: unknown[]) => mockToast(...a), error: jest.fn() },
}))
jest.mock('../lib/analytics', () => ({ track: (...a: unknown[]) => mockTrack(...a) }))
jest.mock('../lib/query', () => ({ ...jest.requireActual('../lib/query'), invalidate: (...a: unknown[]) => mockInvalidate(...a) }))
jest.mock('../hooks/useNeedsConnection', () => ({ useNeedsConnection: () => false }))
jest.mock('../hooks/useIsNarrowWeb', () => ({ useIsNarrowWeb: () => false }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }))

import { SendGameSheetSlot } from '../components/share/SendGameSheetSlot'

const LINK = 'https://vteamvolleyball.com/event/e1'

/** The sheet as the game page's header draws it (`components/event/EventHeaderActions.tsx`). */
function Sheet(props: { visible?: boolean; onDismiss?: () => void; posted?: boolean }) {
  return (
    <SendGameSheetSlot
      visible={props.visible ?? true}
      onDismiss={props.onDismiss ?? (() => {})}
      posted={props.posted}
      eventId="e1"
      title="Friday night 6s"
      eventDate="2026-12-04T23:00:00Z"
      link={LINK}
    />
  )
}

function dm(id: string, user: string, first: string, at: string): ConversationRow {
  return {
    conversation_id: id, type: 'dm', club_id: null, created_at: '2026-11-01T00:00:00Z',
    last_message_at: at, other_user_id: user, other_user_username: first.toLowerCase(),
    other_user_first_name: first, other_user_last_name: 'Test', other_user_avatar_url: null,
    club_name: null, club_avatar_url: null,
  } as unknown as ConversationRow
}
function club(id: string, name: string, at: string): ConversationRow {
  return {
    conversation_id: id, type: 'club', club_id: 'k1', created_at: '2026-11-01T00:00:00Z', last_message_at: at,
    other_user_id: null, club_name: name, club_avatar_url: null,
  } as unknown as ConversationRow
}
const person: MemberSearchResult = { id: 'zed', username: 'zedp', first_name: 'Zed', last_name: 'Park', avatar_url: null, position: [], created_at: '2026-01-01T00:00:00Z' } as unknown as MemberSearchResult

beforeEach(() => {
  jest.useRealTimers()
  mockUserId = 'me'
  mockLoading = false
  mockSilenced = new Set()
  mockConversations = [
    dm('c-ana', 'ana', 'Ana', '2026-12-01T10:00:00Z'),
    club('c-east', 'Eastside', '2026-12-02T10:00:00Z'),
    dm('c-bo', 'bo', 'Bo', '2026-11-20T10:00:00Z'),
  ]
  ;[mockFindDm, mockPost, mockSearch, mockToast, mockTrack, mockInvalidate].forEach(m => m.mockReset())
  mockPost.mockResolvedValue(undefined)
  mockFindDm.mockResolvedValue('c-new')
  mockSearch.mockResolvedValue([])
})

const faceKeys = (r: ReturnType<typeof render>) =>
  r.queryAllByTestId(/^send-game-face-/).map(n => String(n.props.testID).replace('send-game-face-', ''))

describe('Send to sheet', () => {
  it('opens on the chats, most recent first, without silenced players', () => {
    mockSilenced = new Set(['bo'])
    const r = render(<Sheet />)
    expect(r.getByText('Send to')).toBeTruthy()
    expect(faceKeys(r)).toEqual(['c:c-east', 'c:c-ana'])
    expect(r.getByText('Club chat')).toBeTruthy()
    expect(r.getByTestId('send-game-outside')).toBeTruthy()
  })

  it("says it's live when its host just published it", () => {
    const r = render(<Sheet posted />)
    expect(r.getByText("It's live. Send it out.")).toBeTruthy()
  })

  it('spins while the chats load, and asks for a search when there are none', () => {
    mockLoading = true
    mockConversations = []
    const r = render(<Sheet />)
    expect(r.queryByTestId('send-game-faces')).toBeNull()
    expect(r.queryByText('Search for someone to send it to.')).toBeNull()
    mockLoading = false
    r.rerender(<Sheet />)
    expect(r.getByText('Search for someone to send it to.')).toBeTruthy()
  })

  it('searches members after two letters and a pause, after the matching chats', async () => {
    jest.useFakeTimers()
    mockSearch.mockResolvedValue([person, { ...person, id: 'ana', username: 'ana' }])
    const r = render(<Sheet />)
    fireEvent.changeText(r.getByTestId('send-game-search'), 'a')
    act(() => { jest.advanceTimersByTime(300) })
    expect(mockSearch).not.toHaveBeenCalled()
    expect(faceKeys(r)).toEqual(['c:c-east', 'c:c-ana'])

    fireEvent.changeText(r.getByTestId('send-game-search'), 'an')
    act(() => { jest.advanceTimersByTime(249) })
    expect(mockSearch).not.toHaveBeenCalled()
    await act(async () => { jest.advanceTimersByTime(1) })
    expect(mockSearch).toHaveBeenCalledTimes(1)
    expect(mockSearch).toHaveBeenCalledWith('an', { limit: 8, exclude: ['me'] })
    // Ana's chat matches; Zed comes from search; Ana from search is already a chat.
    expect(faceKeys(r)).toEqual(['c:c-ana', 'u:zed'])
    expect(r.getByText('@zedp')).toBeTruthy()
  })

  it('says nobody matched once a search comes back empty', async () => {
    jest.useFakeTimers()
    const r = render(<Sheet />)
    fireEvent.changeText(r.getByTestId('send-game-search'), 'qq')
    await act(async () => { jest.advanceTimersByTime(250) })
    expect(r.getByText('Nobody by that name.')).toBeTruthy()
  })

  it('a failed search shows no people', async () => {
    jest.useFakeTimers()
    mockSearch.mockRejectedValue(new Error('down'))
    const r = render(<Sheet />)
    fireEvent.changeText(r.getByTestId('send-game-search'), 'ze')
    await act(async () => { jest.advanceTimersByTime(250) })
    expect(faceKeys(r)).toEqual([])
    expect(r.getByText('Nobody by that name.')).toBeTruthy()
  })

  it('picking a face swaps the outside row for a note and Send; unpicking brings it back', () => {
    const r = render(<Sheet />)
    fireEvent.press(r.getByTestId('send-game-face-c:c-ana'))
    expect(r.queryByTestId('send-game-outside')).toBeNull()
    expect(r.getByTestId('send-game-note')).toBeTruthy()
    expect(r.getByText('Send to Ana')).toBeTruthy()
    fireEvent.press(r.getByTestId('send-game-face-c:c-east'))
    expect(r.getByText('Send separately')).toBeTruthy()
    fireEvent.press(r.getByTestId('send-game-face-c:c-ana'))
    fireEvent.press(r.getByTestId('send-game-face-c:c-east'))
    expect(r.getByTestId('send-game-outside')).toBeTruthy()
  })

  it('sends the game into each chat, a new DM for a searched person, then the note; toasts and closes', async () => {
    jest.useFakeTimers()
    mockSearch.mockResolvedValue([person])
    const onDismiss = jest.fn()
    const r = render(<Sheet onDismiss={onDismiss} />)
    fireEvent.press(r.getByTestId('send-game-face-c:c-ana'))
    fireEvent.changeText(r.getByTestId('send-game-search'), 'ze')
    await act(async () => { jest.advanceTimersByTime(250) })
    fireEvent.press(r.getByTestId('send-game-face-u:zed'))
    fireEvent.changeText(r.getByTestId('send-game-note'), '  come play  ')
    jest.useRealTimers()
    await act(async () => { fireEvent.press(r.getByTestId('send-game-send')) })

    expect(mockFindDm).toHaveBeenCalledWith('zed')
    const posts = mockPost.mock.calls.map(c => c[0] as { conversation_id: string; content: string; event_id?: string; sender_id: string })
    const games = posts.filter(p => p.event_id === 'e1')
    expect(games.map(p => p.conversation_id).sort()).toEqual(['c-ana', 'c-new'])
    expect(games[0].content).toBe(`${games[0].content.split('\n')[0]}\n${LINK}`)
    expect(games.every(p => p.sender_id === 'me')).toBe(true)
    expect(posts.filter(p => !p.event_id).map(p => [p.conversation_id, p.content]).sort()).toEqual([['c-ana', 'come play'], ['c-new', 'come play']])
    expect(mockInvalidate).toHaveBeenCalledWith('conversations:me')
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'success' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('a failed chat keeps the sheet open and offers Retry', async () => {
    mockPost.mockRejectedValue(new Error('refused'))
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {})
    const onDismiss = jest.fn()
    const r = render(<Sheet onDismiss={onDismiss} />)
    fireEvent.press(r.getByTestId('send-game-face-c:c-ana'))
    await act(async () => { fireEvent.press(r.getByTestId('send-game-send')) })
    expect(onDismiss).not.toHaveBeenCalled()
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({
      title: "Couldn't send", message: 'Not sent to Ana Test.', variant: 'error', action: expect.objectContaining({ label: 'Retry' }),
    }))
    quiet.mockRestore()
  })

  it('starts fresh each time it opens', () => {
    const r = render(<Sheet />)
    fireEvent.changeText(r.getByTestId('send-game-search'), 'An')
    fireEvent.press(r.getByTestId('send-game-face-c:c-ana'))
    fireEvent.changeText(r.getByTestId('send-game-note'), 'hi')
    r.rerender(<Sheet visible={false} />)
    r.rerender(<Sheet visible />)
    expect(r.getByTestId('send-game-search').props.value).toBe('')
    expect(r.queryByTestId('send-game-note')).toBeNull()
    expect(faceKeys(r)).toEqual(['c:c-east', 'c:c-ana', 'c:c-bo'])
  })

  it('shares outside vteam: Copy link, Messages, WhatsApp and More', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never)
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never)
    const r = render(<Sheet />)

    await act(async () => { fireEvent.press(r.getByTestId('send-game-copy')) })
    expect(mockTrack).toHaveBeenCalledWith('share_tapped', { surface: 'event', method: 'copy_link' })
    const message = (share.mock.calls[0][0] as { message: string }).message
    expect(message.endsWith(`\n${LINK}`)).toBe(true)
    expect(r.getByText('Copied')).toBeTruthy()

    fireEvent.press(r.getByLabelText('Messages'))
    const body = encodeURIComponent(message)
    expect(open).toHaveBeenLastCalledWith(Platform.OS === 'ios' ? `sms:&body=${body}` : `sms:?body=${body}`)
    fireEvent.press(r.getByLabelText('WhatsApp'))
    expect(open).toHaveBeenLastCalledWith(`https://wa.me/?text=${body}`)
    expect(mockTrack).toHaveBeenCalledWith('share_tapped', { surface: 'event', method: 'whatsapp' })

    await act(async () => { fireEvent.press(r.getByTestId('send-game-more')) })
    expect(mockTrack).toHaveBeenCalledWith('share_tapped', { surface: 'event', method: 'share_sheet' })
    expect(share).toHaveBeenLastCalledWith(Platform.OS === 'ios' ? { message: message.split('\n')[0], url: LINK } : { message })
    share.mockRestore(); open.mockRestore()
  })
})
