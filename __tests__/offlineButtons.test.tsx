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
import { AuthCta } from '../components/auth/AuthBits'
import { AnchorOptionsMenu } from '../components/AnchorOptionsMenu'
import { ChatComposer } from '../components/chat/ChatComposer'
import { HideFeedSheet } from '../components/events/FeedHiding'
import { SavedFilterSheet } from '../components/events/SavedFilters'
import { ReactionPicker } from '../components/ReactionPicker'
import { NotificationGroupRows } from '../components/settings/NotificationGroupRows'
import { ReauthCard } from '../components/profile/ReauthCard'
import { ServerStatusBar } from '../components/ServerStatusBar'
import { useLiftStatusBar } from '../hooks/useLiftStatusBar'
import { StyleSheet, View } from 'react-native'
import type { ChatComposerProps, HideFeedOption, MessageWithDetails } from '../types'
import type { BringItem, ClubMembershipBarProps, ClubPoll } from '../types'

// #556: what each write button does offline, on the real components (offlineWrites.test.ts checks
// that every screen asks). Pressing one offline must call nothing; back online it works again.

const mockVote = jest.fn()
jest.mock('../hooks/useClubPollActions', () => ({ useClubPollActions: () => ({ vote: mockVote, createPoll: jest.fn(), creating: false }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }))
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]),
}))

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
const message = { id: 'm1', sender_id: 'ana', content: 'See you there', deleted_at: null, event_id: null } as unknown as MessageWithDetails
const picker = { visible: true, position: { x: 0, y: 0 }, onReact: noop, onReply: noop, onEdit: noop, onDelete: noop, onSilence: noop, onDismiss: noop }
const hide = { title: 'Hide this game', entry: { kind: 'item', key: 'e1', label: 'Open gym' } } as unknown as HideFeedOption

type Case = [name: string, testID: string, draw: (onSend: jest.Mock) => React.ReactElement]
const CASES: Case[] = [
  ['Publish game', 'host-submit', send => <HostSubmitButton disabled={false} busy={false} label="Publish game" onPress={send} />],
  ['Join club', 'club-join', send => <ClubMembershipBar club={club} owner={false} member={false} alertsOn={false} membershipBusy={false} alertsBusy={false} onJoin={send} onLeave={noop} onToggleAlerts={noop} />],
  ['Leave club', 'club-leave', send => <ClubMembershipBar club={club} owner={false} member alertsOn membershipBusy={false} alertsBusy={false} onJoin={noop} onLeave={send} onToggleAlerts={noop} />],
  ['club game alerts', 'club-game-alerts', send => <ClubMembershipBar club={club} owner={false} member alertsOn membershipBusy={false} alertsBusy={false} onJoin={noop} onLeave={noop} onToggleAlerts={send} />],
  ["I've paid", 'paid-toggle', send => <PaidToggle paid={false} saving={false} onChange={send} />],
  ['bring an item', 'bring-item-claim', send => <BringListCard items={[item]} viewer={{ userId: 'me', canClaim: true, closed: false }} pending={false} onClaim={send} onRelease={noop} onSignIn={noop} />],
  ['Remove friend', 'friend-remove', send => <FriendManageSheet visible name="Ana" isBestFriend={false} bestFriendCount={0} onToggleBest={noop} onRemove={send} onDismiss={noop} onClosed={noop} />],
  ['Sign in', 'login-submit', send => <AuthCta label="Sign in" onPress={send} testID="login-submit" />],
  ['delete a message', 'message-delete', send => <ReactionPicker {...picker} message={message} viewerUserId="ana" onDelete={send} />],
  ['block from a message', 'message-block', send => <ReactionPicker {...picker} message={message} viewerUserId="me" onSilence={send} />],
  ['hide from the feed', 'hide-option-item', send => <HideFeedSheet visible options={[hide]} onPick={send} onDismiss={noop} />],
  ['save a filter', 'saved-filter-save', send => <SavedFilterSheet visible mode="new" initialName="Sand" initialNotify={false} canNotify={false} onSave={send} onDismiss={noop} />],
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

it('a notification switch can be read but not flipped', () => {
  const flip = jest.fn()
  const view = render(<NotificationGroupRows prefs={{ in_app: {}, push: {} }} leads={[]} onGroup={flip} onOpenReminders={noop} onOpenGameAlerts={noop} />)
  expect(view.getByTestId('notification-group-my_games').props.disabled).toBeFalsy()
  goOffline()
  expect(view.getByTestId('notification-group-my_games').props.disabled).toBe(true)
})

it('a chat menu: blocking waits, reading a profile does not', () => {
  const view = render(
    <AnchorOptionsMenu visible anchor={{ x: 0, y: 0, width: 10, height: 10 }} onDismiss={noop}
      options={[{ key: 'profile', label: 'View profile', onPress: noop }, { key: 'block', label: 'Block', disabled: true, onPress: noop }]} />,
  )
  const items = view.getAllByRole('menuitem')
  expect(items.map(i => !!i.props.accessibilityState?.disabled)).toEqual([false, true])
})

it('confirming it is you, before deleting an account, waits too', () => {
  const confirm = jest.fn().mockResolvedValue(null)
  const view = render(<ReauthCard email="a@b.co" onPassword={confirm} onSendCode={confirm} onVerifyCode={confirm} />)
  fireEvent.changeText(view.getByTestId('reauth-password'), 'hunter22')
  goOffline()
  fireEvent.press(view.getByText(NEEDS_CONNECTION_COPY.action))
  expect(confirm).not.toHaveBeenCalled()
})

it('a chat message: Enter sends nothing offline, so what was typed stays', () => {
  const { Platform } = require('react-native')
  const os = Platform.OS
  Platform.OS = 'web'
  try {
    const send = jest.fn()
    const composer = { text: 'On my way', canSend: true, suggestions: [], send } as unknown as ChatComposerProps['composer']
    const view = render(<ChatComposer composer={composer} isClub={false} replyLabel="" replyBody="" />)
    const enter = () => fireEvent(view.getByLabelText('Message'), 'keyPress', { key: 'Enter' })
    goOffline()
    enter()
    expect(send).not.toHaveBeenCalled()
    goOnline()
    enter()
    expect(send).toHaveBeenCalledTimes(1)
  } finally { Platform.OS = os }
})

it('the offline bar floats above a composer at the bottom, and drops back when it goes', () => {
  function Composer({ active }: { active: boolean }) {
    return <View testID="box" onLayout={useLiftStatusBar(active)} />
  }
  const draw = (active: boolean) => <><Composer active={active} /><ServerStatusBar /></>
  const view = render(draw(true))
  goOffline()
  const bottom = () => {
    let node = view.getByTestId('server-status-bar').parent
    while (node && StyleSheet.flatten(node.props.style)?.bottom === undefined) node = node.parent
    return StyleSheet.flatten(node?.props.style).bottom as number
  }
  const before = bottom()
  act(() => { view.getByTestId('box').props.onLayout({ nativeEvent: { layout: { height: 180 } } }) })
  expect(bottom()).toBeGreaterThan(180)
  view.rerender(draw(false))
  expect(bottom()).toBe(before)
})
