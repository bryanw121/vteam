/**
 * What the game card in chat does (refactor 11/12 part 3f, characterization): it shows a loading
 * block, then the game, or the message's text and "This game was removed." when the game is gone;
 * Join signs a signed-in reader up from the card (a guest is asked to sign in first); Join waits
 * while offline; every other button, the cover and Details open the game page once, with the tap
 * tracked by label. The real `useChatGame` runs over a mocked api, so moving the card's data and
 * actions out of it can't change any of this.
 */
import React from 'react'
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native'
import { NEEDS_CONNECTION_COPY } from '../constants/copy'
import type { ChatGameEvent } from '../types'

const mockFetchChatGame = jest.fn()
const mockWriteSelf = jest.fn()
const mockOpenPage = jest.fn()
const mockTrack = jest.fn()
const mockRequireSignIn = jest.fn()
let mockOffline = false
let mockUserId: string | null = 'me'
const mockRouter = { push: jest.fn() }

jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: mockUserId, isGuest: !mockUserId }) }))
jest.mock('../hooks/useNeedsConnection', () => ({ useNeedsConnection: () => mockOffline }))
jest.mock('../hooks/useRequireSignIn', () => ({ useRequireSignIn: () => mockRequireSignIn }))
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))
jest.mock('../lib/openPage', () => ({ openPage: (...a: unknown[]) => mockOpenPage(...a) }))
jest.mock('../lib/analytics', () => ({ track: (...a: unknown[]) => mockTrack(...a) }))
jest.mock('../hooks/chat/room/api', () => ({ fetchChatGame: (...a: unknown[]) => mockFetchChatGame(...a) }))
jest.mock('../hooks/event/api', () => ({ writeSelf: (...a: unknown[]) => mockWriteSelf(...a) }))
jest.mock('../lib/attendance', () => ({ applySelf: jest.fn(), selfStatusOf: (r: unknown) => (r as { status?: string } | null)?.status ?? 'attending' }))
jest.mock('../lib/toast', () => ({ toast: { show: jest.fn(), error: jest.fn() } }))

import { ChatGameCard } from '../components/chat/ChatGameCard'
import { useChatGameCard } from '../hooks/chat/useChatGameCard'
import { __resetQueryCache } from '../lib/query'

const DAY = 86_400_000
const game = (over: Partial<ChatGameEvent> = {}): ChatGameEvent => ({
  id: 'g1',
  title: 'Sunday sixes',
  event_date: new Date(Date.now() + DAY).toISOString(),
  duration_minutes: 120,
  location: 'Riverside Courts',
  surface: 'sand',
  max_attendees: 12,
  price: null,
  requires_approval: false,
  cancelled_at: null,
  created_by: 'host',
  attending: 10,
  my_status: null,
  ...over,
} as ChatGameEvent)

/** The card as `MessageBubble` draws it. */
function Card(props: { eventId?: string; fallbackText?: string | null }) {
  return <ChatGameCard eventId={props.eventId ?? 'g1'} fallbackText={props.fallbackText ?? null} useChatGameCard={useChatGameCard} />
}

beforeEach(() => {
  __resetQueryCache()
  mockOffline = false
  mockUserId = 'me'
  mockFetchChatGame.mockReset().mockResolvedValue(game())
  mockWriteSelf.mockReset().mockResolvedValue({ status: 'attending' })
  mockOpenPage.mockReset()
  mockTrack.mockReset()
  mockRequireSignIn.mockReset().mockReturnValue(true)
})

describe('ChatGameCard', () => {
  it('shows a loading block, then the game with its spots, reading it once for the viewer', async () => {
    const { getByTestId, findByText, getByText } = render(<Card />)
    expect(getByTestId('chat-game-loading')).toBeTruthy()
    await findByText('Sunday sixes')
    expect(getByText('2 spots left')).toBeTruthy()
    expect(getByText('Riverside Courts')).toBeTruthy()
    within(getByTestId('chat-game-action')).getByText('Join game')
    expect(mockFetchChatGame).toHaveBeenCalledTimes(1)
    expect(mockFetchChatGame).toHaveBeenCalledWith('g1', 'me')
  })

  it('shows the message and says the game was removed when it is gone', async () => {
    mockFetchChatGame.mockResolvedValue(null)
    const { findByText } = render(<Card fallbackText="Come play" />)
    await findByText('Come play\nThis game was removed.')
  })

  it('joins from the card when signed in, without opening the game', async () => {
    const { findByTestId } = render(<Card />)
    const button = await findByTestId('chat-game-action')
    await act(async () => { fireEvent.press(button) })
    expect(mockRequireSignIn).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(mockWriteSelf).toHaveBeenCalledWith('g1', 'me', 'join'))
    expect(mockOpenPage).not.toHaveBeenCalled()
  })

  it('asks a guest to sign in and joins nothing when they do not', async () => {
    mockRequireSignIn.mockReturnValue(false)
    const { findByTestId } = render(<Card />)
    await act(async () => { fireEvent.press(await findByTestId('chat-game-action')) })
    expect(mockRequireSignIn).toHaveBeenCalledTimes(1)
    expect(mockWriteSelf).not.toHaveBeenCalled()
    expect(mockOpenPage).not.toHaveBeenCalled()
  })

  it('waits while offline: Join says so and is disabled', async () => {
    mockOffline = true
    const { findByTestId } = render(<Card />)
    const button = await findByTestId('chat-game-action')
    within(button).getByText(NEEDS_CONNECTION_COPY.action)
    fireEvent.press(button)
    expect(mockRequireSignIn).not.toHaveBeenCalled()
    expect(mockWriteSelf).not.toHaveBeenCalled()
  })

  it('opens the game page for a paid game, tracking the button label', async () => {
    mockFetchChatGame.mockResolvedValue(game({ price: 12 }))
    const { findByTestId } = render(<Card />)
    const button = await findByTestId('chat-game-action')
    within(button).getByText('Join · $12')
    fireEvent.press(button)
    expect(mockWriteSelf).not.toHaveBeenCalled()
    expect(mockTrack).toHaveBeenCalledWith('chat_game_opened', { label: 'Join · $12' })
    expect(mockOpenPage).toHaveBeenCalledWith(mockRouter, '/event/g1')
  })

  it('opens the game from the cover and from Details', async () => {
    const { findByTestId, getByLabelText } = render(<Card />)
    fireEvent.press(await findByTestId('chat-game-details'))
    expect(mockTrack).toHaveBeenLastCalledWith('chat_game_opened', { label: 'details' })
    fireEvent.press(getByLabelText(/^Sunday sixes, /))
    expect(mockTrack).toHaveBeenLastCalledWith('chat_game_opened', { label: 'cover' })
    expect(mockOpenPage).toHaveBeenCalledTimes(2)
  })

  it("shows the viewer's place instead of a button when they are going", async () => {
    mockFetchChatGame.mockResolvedValue(game({ my_status: 'attending' }))
    const { findByTestId, queryByTestId } = render(<Card />)
    within(await findByTestId('chat-game-status')).getByText("You're going")
    expect(queryByTestId('chat-game-action')).toBeNull()
  })
})
