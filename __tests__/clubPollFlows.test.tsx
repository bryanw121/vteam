/**
 * What a club poll does when tapped (refactor 11/12 part 3b, characterization): a vote goes to the
 * club's poll actions with the next picks, "Game posted" opens the game, and an owner's "Create game
 * for <time>" opens New game titled after the club and day. Rendered through ClubPostCard, so the
 * move of these callbacks out of PollBlock can't change them.
 */
import React from 'react'
import { fireEvent, render } from '@testing-library/react-native'
import { routes } from '../utils/routes'
import { pollGameTitle } from '../hooks/club/rules'
import { __resetServerHealth } from '../lib/serverHealth'
import type { ClubPostWithFeed } from '../types'

const mockVote = jest.fn()
const mockPush = jest.fn()
jest.mock('../hooks/useClubPollActions', () => ({ useClubPollActions: (clubId: string) => ({ vote: (...a: unknown[]) => mockVote(clubId, ...a), createPoll: jest.fn(), creating: false }) }))
jest.mock('../hooks/club/api', () => ({ addClubPostComment: jest.fn(), createClubPost: jest.fn(), setClubPostLike: jest.fn() }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
import { ClubPostCard } from '../components/ClubPostCard'
import { useClubPostCard } from '../hooks/club/useClubPostCard'

beforeEach(() => { __resetServerHealth(); mockVote.mockClear(); mockPush.mockClear() })

const option = (id: string, position: number, label: string, startsAt: string | null, voters: string[] = []) => ({
  id, position, label, starts_at: startsAt, club_poll_votes: voters.map(user_id => ({ user_id })),
})

function post(poll: Record<string, unknown>): ClubPostWithFeed {
  return {
    id: 'p1', club_id: 'c1', body: 'Which night?', created_at: '2026-12-01T12:00:00Z', created_by: 'owner',
    profiles: { id: 'owner', first_name: 'Ana', last_name: 'Ruiz', username: 'ana', avatar_url: null, selected_border: null },
    club_post_likes: [{ count: 0 }], club_post_comments: [], club_polls: [poll],
  } as unknown as ClubPostWithFeed
}

const draw = (p: ClubPostWithFeed, owner = false) => render(
  <ClubPostCard post={p} likedByMe={false} currentUserId="me" isClubMember isClubOwner={owner} memberName={() => 'Member'} clubName="Eastside" onDataChanged={() => {}} useClubPostCard={useClubPostCard} />,
)

it('a single-choice vote sends the tapped option to the post\'s club', () => {
  const view = draw(post({ kind: 'text', multi: false, closes_at: null, event_id: null, club_poll_options: [option('o1', 0, 'Tuesday', null), option('o2', 1, 'Thursday', null)] }))
  fireEvent.press(view.getByTestId('poll-option-1'))
  expect(mockVote).toHaveBeenCalledWith('c1', 'p1', ['o2'])
})

it('a multi-choice vote adds to the picks already made', () => {
  const view = draw(post({ kind: 'text', multi: true, closes_at: null, event_id: null, club_poll_options: [option('o1', 0, 'Tuesday', null, ['me']), option('o2', 1, 'Thursday', null)] }))
  fireEvent.press(view.getByTestId('poll-option-1'))
  expect(mockVote).toHaveBeenCalledWith('c1', 'p1', ['o1', 'o2'])
})

it('"Game posted" opens the game the poll made', () => {
  const view = draw(post({ kind: 'time', multi: false, closes_at: '2026-01-01T00:00:00Z', event_id: 'e9', club_poll_options: [option('o1', 0, 'Fri 7 PM', '2099-01-09T01:00:00Z', ['me'])] }))
  fireEvent.press(view.getByTestId('poll-event-link'))
  expect(mockPush).toHaveBeenCalledWith(routes.event('e9'))
})

it('an owner\'s "Create game for" opens New game for the winning time, titled after the club', () => {
  const startsAt = '2099-01-09T01:00:00Z'
  const view = draw(post({ kind: 'time', multi: false, closes_at: '2026-01-01T00:00:00Z', event_id: null, club_poll_options: [option('o1', 0, 'Fri 7 PM', startsAt, ['me', 'bo'])] }), true)
  expect(view.getByTestId('poll-hear-first')).toBeTruthy()
  fireEvent.press(view.getByTestId('poll-create-event'))
  expect(mockPush).toHaveBeenCalledWith(routes.host({ clubId: 'c1', date: startsAt, title: pollGameTitle('Eastside', startsAt) ?? 'Which night?', pollId: 'p1', pollOptionId: 'o1' }))
})

it('a member who isn\'t the owner gets no Create game', () => {
  const view = draw(post({ kind: 'time', multi: false, closes_at: '2026-01-01T00:00:00Z', event_id: null, club_poll_options: [option('o1', 0, 'Fri 7 PM', '2099-01-09T01:00:00Z', ['me'])] }))
  expect(view.queryByTestId('poll-create-event')).toBeNull()
})
