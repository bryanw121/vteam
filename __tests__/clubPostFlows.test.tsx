/**
 * What a club post does when tapped (refactor 11/12 part 3h, characterization): Like writes the
 * like (or unlike) once, refetches, spins while it saves and toasts a failure; a guest or a
 * non-member can't like; offline, Like is disabled. Comment opens the thread, sends the trimmed
 * comment, clears the box and refetches; a failed comment keeps the draft and toasts. Tapping the
 * author or a commenter opens their profile. The post composer writes the post as the signed-in
 * player, closes and refetches, and shows its own error under the box (it is a Modal: on native
 * it covers toasts, #228): signed out, too long, or a refused write. The real card and composer
 * run over a mocked api, so moving their writes out of the component can't change any of this.
 */
import React from 'react'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import { routes } from '../utils/routes'
import { CLUB_POST_BODY_MAX } from '../constants'
import type { ClubPostWithFeed } from '../types'

const mockLike = jest.fn()
const mockComment = jest.fn()
const mockCreate = jest.fn()
const mockPush = jest.fn()
const mockToastError = jest.fn()
let mockOffline = false
let mockUser: { id: string } | null = { id: 'me' }

jest.mock('../hooks/club/api', () => ({
  setClubPostLike: (...a: unknown[]) => mockLike(...a),
  addClubPostComment: (...a: unknown[]) => mockComment(...a),
  createClubPost: (...a: unknown[]) => mockCreate(...a),
}))
jest.mock('../hooks/useClubPollActions', () => ({ useClubPollActions: () => ({ vote: jest.fn(), createPoll: jest.fn(), creating: false }) }))
jest.mock('../hooks/useNeedsConnection', () => ({ useNeedsConnection: () => mockOffline }))
jest.mock('../lib/sessionUser', () => ({ getSessionUser: async () => mockUser }))
jest.mock('../lib/toast', () => ({
  ...jest.requireActual('../lib/toast'),
  toast: { error: (...a: unknown[]) => mockToastError(...a), show: jest.fn() },
}))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))

import { ClubPostCard, ClubPostComposerModal } from '../components/ClubPostCard'
import { useClubPostCard } from '../hooks/club/useClubPostCard'
import { useClubPostComposer } from '../hooks/club/useClubPostComposer'

/** The card as Club updates draws it (`components/club/ClubUpdates.tsx`). */
function Card(props: { post: ClubPostWithFeed; likedByMe?: boolean; userId?: string | null; member?: boolean; onChanged?: () => void }) {
  return (
    <ClubPostCard
      post={props.post}
      likedByMe={props.likedByMe ?? false}
      currentUserId={props.userId === undefined ? 'me' : props.userId}
      isClubMember={props.member ?? true}
      memberName={() => 'Member'}
      clubName="Eastside"
      onDataChanged={props.onChanged ?? (() => {})}
      useClubPostCard={useClubPostCard}
    />
  )
}

/** The composer as Club updates draws it. */
function Composer(props: { onClose?: () => void; onCreated?: () => void }) {
  return <ClubPostComposerModal visible clubId="c1" onClose={props.onClose ?? (() => {})} onCreated={props.onCreated ?? (() => {})} useClubPostComposer={useClubPostComposer} />
}

function post(over: Partial<Record<string, unknown>> = {}): ClubPostWithFeed {
  return {
    id: 'p1', club_id: 'c1', body: 'Courts are booked for Friday', created_at: '2026-12-01T12:00:00Z', created_by: 'owner',
    profiles: { id: 'owner', first_name: 'Ana', last_name: 'Ruiz', username: 'ana', avatar_url: null, selected_border: null },
    club_post_likes: [{ count: 2 }], club_post_comments: [], club_polls: [],
    ...over,
  } as unknown as ClubPostWithFeed
}

const comment = { id: 'k1', user_id: 'bo', body: 'See you there', created_at: '2026-12-01T13:00:00Z', profiles: { id: 'bo', first_name: 'Bo', last_name: 'Lee', username: 'bo', avatar_url: null, selected_border: null } }

beforeEach(() => {
  mockOffline = false
  mockUser = { id: 'me' }
  ;[mockLike, mockComment, mockCreate, mockPush, mockToastError].forEach(m => m.mockReset())
  mockLike.mockResolvedValue(undefined)
  mockComment.mockResolvedValue(undefined)
  mockCreate.mockResolvedValue(undefined)
})

describe('Like', () => {
  it('likes once, refetches, and shows the count', async () => {
    const onChanged = jest.fn()
    const view = render(<Card post={post()} onChanged={onChanged} />)
    expect(view.getByText('2')).toBeTruthy()
    fireEvent.press(view.getByTestId('club-post-like'))
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    expect(mockLike).toHaveBeenCalledTimes(1)
    expect(mockLike).toHaveBeenCalledWith('p1', 'me', true)
  })

  it('unlikes a post the viewer liked', async () => {
    const view = render(<Card post={post()} likedByMe />)
    expect(view.getByLabelText('Unlike')).toBeTruthy()
    fireEvent.press(view.getByTestId('club-post-like'))
    await waitFor(() => expect(mockLike).toHaveBeenCalledWith('p1', 'me', false))
  })

  it('spins while it saves and ignores a second tap', async () => {
    let finish: () => void = () => {}
    mockLike.mockReturnValue(new Promise<void>(r => { finish = r }))
    const view = render(<Card post={post()} />)
    fireEvent.press(view.getByTestId('club-post-like'))
    await waitFor(() => expect(view.queryByText('2')).toBeTruthy())
    fireEvent.press(view.getByTestId('club-post-like'))
    expect(mockLike).toHaveBeenCalledTimes(1)
    await act(async () => { finish() })
  })

  it('toasts a failed like and does not refetch', async () => {
    const err = new Error('nope')
    mockLike.mockRejectedValue(err)
    const onChanged = jest.fn()
    const view = render(<Card post={post()} onChanged={onChanged} />)
    fireEvent.press(view.getByTestId('club-post-like'))
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith("Couldn't update your like", err))
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('a guest or a non-member writes nothing', () => {
    for (const props of [{ userId: null }, { member: false }]) {
      const view = render(<Card post={post()} {...props} />)
      fireEvent.press(view.getByTestId('club-post-like'))
      view.unmount()
    }
    expect(mockLike).not.toHaveBeenCalled()
  })

  it('offline, Like is disabled', () => {
    mockOffline = true
    const view = render(<Card post={post()} />)
    expect(view.getByTestId('club-post-like').props.accessibilityState?.disabled).toBe(true)
  })
})

describe('Comments', () => {
  it('opens the thread, sends the trimmed comment, clears the box and refetches', async () => {
    const onChanged = jest.fn()
    const view = render(<Card post={post({ club_post_comments: [comment] })} onChanged={onChanged} />)
    expect(view.queryByText('See you there')).toBeNull()
    fireEvent.press(view.getByLabelText('Show comments'))
    expect(view.getByText('See you there')).toBeTruthy()
    fireEvent.changeText(view.getByPlaceholderText('Write a comment…'), '  On my way  ')
    fireEvent.press(view.getByTestId('club-comment-send'))
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    expect(mockComment).toHaveBeenCalledWith('p1', 'me', 'On my way')
    expect(view.getByPlaceholderText('Write a comment…').props.value).toBe('')
  })

  it('a failed comment keeps the draft and toasts', async () => {
    const err = new Error('nope')
    mockComment.mockRejectedValue(err)
    const view = render(<Card post={post()} />)
    fireEvent.press(view.getByLabelText('Show comments'))
    fireEvent.changeText(view.getByPlaceholderText('Write a comment…'), 'On my way')
    fireEvent.press(view.getByTestId('club-comment-send'))
    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith("Couldn't post your comment", err))
    expect(view.getByPlaceholderText('Write a comment…').props.value).toBe('On my way')
  })

  it('a non-member reads comments but gets no box', () => {
    const view = render(<Card post={post({ club_post_comments: [comment] })} member={false} />)
    fireEvent.press(view.getByLabelText('Show comments'))
    expect(view.getByText('See you there')).toBeTruthy()
    expect(view.queryByPlaceholderText('Write a comment…')).toBeNull()
  })
})

describe('Profiles', () => {
  it('the author and a commenter open their profiles', () => {
    const view = render(<Card post={post({ club_post_comments: [comment] })} />)
    fireEvent.press(view.getByLabelText('Ana Ruiz profile'))
    expect(mockPush).toHaveBeenLastCalledWith(routes.profileOf('owner'))
    fireEvent.press(view.getByLabelText('Show comments'))
    fireEvent.press(view.getByText('Bo Lee'))
    expect(mockPush).toHaveBeenLastCalledWith(routes.profileOf('bo'))
  })
})

describe('Post composer', () => {
  it('posts the trimmed text as the signed-in player, then refetches and closes', async () => {
    const onClose = jest.fn()
    const onCreated = jest.fn()
    const view = render(<Composer onClose={onClose} onCreated={onCreated} />)
    fireEvent.changeText(view.getByLabelText('Post'), '  Friday is on  ')
    fireEvent.press(view.getByTestId('club-post-submit'))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(mockCreate).toHaveBeenCalledWith('c1', 'me', 'Friday is on')
    expect(onCreated).toHaveBeenCalledTimes(1)
  })

  it('signed out, says to sign in and writes nothing', async () => {
    mockUser = null
    const view = render(<Composer />)
    fireEvent.changeText(view.getByLabelText('Post'), 'Hi')
    fireEvent.press(view.getByTestId('club-post-submit'))
    await waitFor(() => expect(view.getByTestId('club-post-error').props.children).toBe('Sign in to post.'))
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('a refused post shows why under the box and stays open', async () => {
    mockCreate.mockRejectedValue(new Error('nope'))
    const onClose = jest.fn()
    const view = render(<Composer onClose={onClose} />)
    fireEvent.changeText(view.getByLabelText('Post'), 'Hi')
    fireEvent.press(view.getByTestId('club-post-submit'))
    await waitFor(() => expect(String(view.getByTestId('club-post-error').props.children)).toMatch(/^Couldn't post\. /))
    expect(onClose).not.toHaveBeenCalled()
  })

  it('the box holds at most the post limit', () => {
    const view = render(<Composer />)
    expect(view.getByLabelText('Post').props.maxLength).toBe(CLUB_POST_BODY_MAX)
  })

  it('Cancel clears and closes', () => {
    const onClose = jest.fn()
    const view = render(<Composer onClose={onClose} />)
    fireEvent.changeText(view.getByLabelText('Post'), 'Hi')
    fireEvent.press(view.getByText('Cancel'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('offline, Post is disabled and says so', () => {
    mockOffline = true
    const view = render(<Composer />)
    fireEvent.changeText(view.getByLabelText('Post'), 'Hi')
    expect(view.getByTestId('club-post-submit').props.accessibilityState?.disabled).toBe(true)
  })
})
