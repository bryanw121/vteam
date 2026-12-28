import React from 'react'
import { Animated } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { claimsTimeSwipe, revealOffset, SWIPE_REVEAL } from '../utils/chatSwipe'
import { ChatRevealContext } from '../hooks/chat/useChatSwipe'
import { MessageBubble } from '../components/MessageBubble'
import { cityTime } from '../utils/cityTime'
import type { ChatGameCardProps, MessageWithDetails } from '../types'

/** These messages carry no game, so the card's view-model is never called. */
const noCard: ChatGameCardProps['useChatGameCard'] = () => { throw new Error('no game in these messages') }

describe('swipe left for message times', () => {
  it('claims only a clearly sideways move to the left', () => {
    expect(claimsTimeSwipe(-30, 4)).toBe(true)
    expect(claimsTimeSwipe(30, 0)).toBe(false) // right: not ours
    expect(claimsTimeSwipe(-20, -15)).toBe(false) // mostly a scroll
    expect(claimsTimeSwipe(-6, 0)).toBe(false) // a wobble
  })

  it('slides the times in no further than the reveal', () => {
    expect(revealOffset(20)).toBe(0)
    expect(revealOffset(-30)).toBe(-30)
    expect(revealOffset(-500)).toBe(-SWIPE_REVEAL)
  })
})

const at = '2026-12-08T23:06:00.000Z'
const msg: MessageWithDetails = {
  id: 'm1', conversation_id: 'c1', sender_id: 'me', content: 'Hello', image_url: null, event_id: null, reply_to_id: null,
  created_at: at, deleted_at: null, edited_at: null, message_reactions: [], reply_to: null,
  profiles: { id: 'me', username: 'maya', first_name: 'Maya', last_name: null, avatar_url: null, selected_border: null },
} as MessageWithDetails

const bubble = (
  <MessageBubble
    message={msg} isOwn showAvatar={false}
    onLongPress={() => {}} onReplyPress={() => {}} onImagePress={() => {}} onRetryPress={() => {}} useChatGameCard={noCard}
  />
)

describe('MessageBubble times', () => {
  it('draws each message time while the chat is swiped', () => {
    render(<ChatRevealContext.Provider value={{ offset: new Animated.Value(-30), active: true }}>{bubble}</ChatRevealContext.Provider>)
    expect(screen.getByText(cityTime(new Date(at)))).toBeTruthy()
  })

  it('draws no swipe times at rest, where they would sit past the edge', () => {
    render(<ChatRevealContext.Provider value={{ offset: new Animated.Value(0), active: false }}>{bubble}</ChatRevealContext.Provider>)
    expect(screen.queryByText(cityTime(new Date(at)))).toBeNull()
  })

  it('draws no time under a message at rest outside a room', () => {
    render(bubble)
    expect(screen.queryByText(cityTime(new Date(at)))).toBeNull()
  })
})

describe('MessageBubble width (Messenger-like)', () => {
  const widths = (json: unknown): unknown[] => {
    const out: unknown[] = []
    const walk = (n: any) => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) return n.forEach(walk)
      const st = [n.props?.style].flat(Infinity).filter(Boolean)
      st.forEach((s: any) => { if (s.width === 28) out.push(s) })
      walk(n.children)
    }
    walk(json)
    return out
  }

  it('keeps no avatar column beside your own messages, so they reach the edge', () => {
    const { toJSON } = render(bubble)
    expect(widths(toJSON())).toHaveLength(0)
  })

  it('puts the other person\'s picture beside the last message of a run in a DM, and keeps the space on the others', () => {
    const them = { ...msg, sender_id: 'them' }
    const props = { onLongPress: () => {}, onReplyPress: () => {}, onImagePress: () => {}, onRetryPress: () => {}, useChatGameCard: noCard }
    const shown = render(<MessageBubble message={them} isOwn={false} showAvatar={false} peerAvatar="show" {...props} />).toJSON()
    expect(widths(shown).length).toBeGreaterThan(1) // the column and the round picture
    const spaced = render(<MessageBubble message={them} isOwn={false} showAvatar={false} peerAvatar="space" {...props} />).toJSON()
    expect(widths(spaced)).toHaveLength(1) // the column only
  })

  it('keeps the avatar column for other people in club chats', () => {
    const { toJSON } = render(
      <MessageBubble
        message={{ ...msg, sender_id: 'them' }} isOwn={false} showAvatar
        onLongPress={() => {}} onReplyPress={() => {}} onImagePress={() => {}} onRetryPress={() => {}} useChatGameCard={noCard}
      />,
    )
    expect(widths(toJSON()).length).toBeGreaterThan(0)
  })
})

import { chatSwipeHandlers } from '../hooks/chat/useChatSwipe'

describe('swiping again quickly', () => {
  const g = (dx: number) => ({ dx, dy: 0 }) as never
  const ev = {} as never

  it('keeps the times showing when a second swipe starts before the first has sprung back', () => {
    jest.useFakeTimers()
    const offset = new Animated.Value(0)
    let active = false
    const h = chatSwipeHandlers(offset, on => { active = on })
    h.onPanResponderGrant!(ev, g(0)); h.onPanResponderMove!(ev, g(-60)); h.onPanResponderRelease!(ev, g(-60))
    jest.advanceTimersByTime(30) // still springing back
    h.onPanResponderGrant!(ev, g(0)); h.onPanResponderMove!(ev, g(-40))
    jest.advanceTimersByTime(1000)
    expect(active).toBe(true)
    h.onPanResponderRelease!(ev, g(-40))
    jest.advanceTimersByTime(2000)
    expect(active).toBe(false)
    jest.useRealTimers()
  })
})
