import React from 'react'
import { act, fireEvent, render } from '@testing-library/react-native'
import { __resetServerHealth, reportRequest } from '../lib/serverHealth'
import { NEEDS_CONNECTION_COPY } from '../constants/copy'
import { Button } from '../components/Button'
import { DiscussionComposer } from '../components/DiscussionComposer'
import { BringListCard } from '../components/event/BringListCard'
import { PaidToggle } from '../components/event/PaidToggle'
import { ClubMembershipBar } from '../components/club/ClubMembershipBar'
import { PollBlock } from '../components/club/PollBlock'
import { HostSubmitButton } from '../components/host/HostSubmitButton'
import { FriendManageSheet } from '../components/profile/FriendManageSheet'
import type { BringItem, ClubMembershipBarProps, ClubPoll } from '../types'

// #556: what each write button does offline, on the real components (offlineWrites.test.ts checks
// that every screen asks). Pressing one offline must call nothing; back online it works again.

const mockVote = jest.fn()
jest.mock('../hooks/useClubPollActions', () => ({ useClubPollActions: () => ({ vote: mockVote, createPoll: jest.fn(), creating: false }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))

const goOffline = () => act(() => { reportRequest('network'); reportRequest('network') })
const goOnline = () => act(() => { reportRequest('ok') })

beforeEach(() => { __resetServerHealth(); mockVote.mockClear() })
afterEach(() => __resetServerHealth())

const poll = {
  kind: 'text', multi: false, closes_at: null, event_id: null,
  club_poll_options: [
    { id: 'o1', position: 0, label: 'Tuesday', starts_at: null, club_poll_votes: [] },
    { id: 'o2', position: 1, label: 'Thursday', starts_at: null, club_poll_votes: [] },
  ],
} as unknown as ClubPoll
const item: BringItem = { id: 'b1', label: 'Net', quantity: 1, claimed: 0, required: true, position: 0, claimers: [] }
const club = { id: 'c1', name: 'Eastside', membership_type: 'open' } as ClubMembershipBarProps['club']
const noop = () => {}

type Case = [name: string, testID: string, draw: (onSend: jest.Mock) => React.ReactElement]
const CASES: Case[] = [
  ['Publish game', 'host-submit', send => <HostSubmitButton disabled={false} busy={false} label="Publish game" onPress={send} />],
  ['Join club', 'club-join', send => <ClubMembershipBar club={club} owner={false} member={false} alertsOn={false} membershipBusy={false} alertsBusy={false} onJoin={send} onLeave={noop} onToggleAlerts={noop} />],
  ['Leave club', 'club-leave', send => <ClubMembershipBar club={club} owner={false} member alertsOn membershipBusy={false} alertsBusy={false} onJoin={noop} onLeave={send} onToggleAlerts={noop} />],
  ['club game alerts', 'club-game-alerts', send => <ClubMembershipBar club={club} owner={false} member alertsOn membershipBusy={false} alertsBusy={false} onJoin={noop} onLeave={noop} onToggleAlerts={send} />],
  ["I've paid", 'paid-toggle', send => <PaidToggle paid={false} saving={false} onChange={send} />],
  ['bring an item', 'bring-item-claim', send => <BringListCard items={[item]} viewer={{ userId: 'me', canClaim: true, closed: false }} pending={false} onClaim={send} onRelease={noop} onSignIn={noop} />],
  ['Remove friend', 'friend-remove', send => <FriendManageSheet visible name="Ana" isBestFriend={false} bestFriendCount={0} onToggleBest={noop} onRemove={send} onDismiss={noop} onClosed={noop} />],
]

it.each(CASES)('%s: nothing is sent offline, and it works again after', (_name, testID, draw) => {
  const send = jest.fn()
  const view = render(draw(send))
  goOffline()
  fireEvent.press(view.queryByTestId(testID) ?? view.getByTestId('host-needs-connection'))
  expect(send).not.toHaveBeenCalled()
  goOnline()
  fireEvent.press(view.getByTestId(testID))
  expect(send).toHaveBeenCalledTimes(1)
})

it('a comment is kept, not sent, and goes out once back online', async () => {
  const post = jest.fn().mockResolvedValue(undefined)
  const view = render(<DiscussionComposer mentionableUsers={[]} onPost={post} />)
  fireEvent.changeText(view.getByPlaceholderText('Add a comment…'), 'On my way')
  goOffline()
  expect(view.getByPlaceholderText(NEEDS_CONNECTION_COPY.comment).props.value).toBe('On my way')
  fireEvent.press(view.getByTestId('comment-send'))
  expect(post).not.toHaveBeenCalled()
  goOnline()
  await act(async () => { fireEvent.press(view.getByTestId('comment-send')) })
  expect(post).toHaveBeenCalledWith('On my way', false, [])
})

it('a poll says voting needs a connection, and takes no vote', () => {
  const view = render(<PollBlock postId="p1" clubId="c1" poll={poll} question="Which night?" currentUserId="me" isOwner={false} memberName={() => 'Member'} />)
  goOffline()
  expect(view.getByText(new RegExp(NEEDS_CONNECTION_COPY.vote))).toBeTruthy()
  fireEvent.press(view.getByTestId('poll-option-0'))
  expect(mockVote).not.toHaveBeenCalled()
  goOnline()
  fireEvent.press(view.getByTestId('poll-option-0'))
  expect(mockVote).toHaveBeenCalledTimes(1)
})

it('Button: "label" says why, "dim" keeps its words, and a plain button is left alone', () => {
  const view = render(<><Button label="Add friend" needsConnection="label" onPress={noop} testID="a" /><Button label="Decline" needsConnection="dim" onPress={noop} testID="b" /><Button label="Close" onPress={noop} testID="c" /></>)
  goOffline()
  expect(view.queryByText('Add friend')).toBeNull()
  expect(view.getByText(NEEDS_CONNECTION_COPY.action)).toBeTruthy()
  expect(view.getByText('Decline')).toBeTruthy()
  expect(view.getByTestId('b').props.accessibilityState).toMatchObject({ disabled: true })
  expect(view.getByTestId('c').props.accessibilityState?.disabled).toBeFalsy()
})
