import { gameMessageText, searchFaces, sendFaces, sendLabel, sentText } from '../utils/sendGame'
import { chatGameAction, chatGameSpots } from '../utils/chatGame'
import type { ChatGameEvent, ConversationRow, MemberSearchResult } from '../types'

function row(over: Partial<ConversationRow>): ConversationRow {
  return {
    conversation_id: 'c', type: 'dm', club_id: null, created_at: '2026-12-01T00:00:00Z', last_message_id: null,
    last_message_content: null, last_message_image_url: null, last_message_at: null, last_message_deleted_at: null,
    last_sender_id: null, last_sender_username: null, last_sender_first_name: null, last_sender_last_name: null,
    unread_count: 0, other_user_id: 'u', other_user_username: 'ana', other_user_first_name: 'Ana', other_user_last_name: null,
    other_user_avatar_url: null, other_user_selected_border: null, club_name: null, club_avatar_url: null, my_last_read_at: null,
    ...over,
  }
}

const GAME: ChatGameEvent = {
  id: 'g', title: 'Sand 6s', event_date: '2026-12-12T00:30:00Z', duration_minutes: 120, location: 'Pflugerville',
  surface: 'sand', max_attendees: 12, price: null, requires_approval: false, cancelled_at: null, created_by: 'host',
  attending: 10, my_status: null,
}
const BEFORE = Date.parse('2026-12-10T00:00:00Z')

describe('sendFaces', () => {
  it('lists club chats and DMs, most recent first, leaving out deleted and silenced people', () => {
    const faces = sendFaces([
      row({ conversation_id: 'old', other_user_id: 'a', other_user_first_name: 'Old', last_message_at: '2026-12-01T00:00:00Z' }),
      row({ conversation_id: 'club', type: 'club', other_user_id: null, club_name: 'Sand Sundays', last_message_at: '2026-12-07T00:00:00Z' }),
      row({ conversation_id: 'gone', other_user_id: null, last_message_at: '2026-12-08T00:00:00Z' }),
      row({ conversation_id: 'muted', other_user_id: 'm', last_message_at: '2026-12-09T00:00:00Z' }),
      row({ conversation_id: 'new', other_user_id: 'b', other_user_first_name: 'Leo', last_message_at: '2026-12-06T00:00:00Z' }),
    ], new Set(['m']))
    expect(faces.map(f => f.name)).toEqual(['Sand Sundays', 'Leo', 'Old'])
    expect(faces[0]).toMatchObject({ club: true, conversationId: 'club', userId: null, key: 'c:club' })
  })
})

describe('searchFaces', () => {
  const faces = sendFaces([row({ conversation_id: 'c1', other_user_id: 'ana', other_user_first_name: 'Ana' })])
  const people: MemberSearchResult[] = [
    { id: 'ana', username: 'ana', first_name: 'Ana', last_name: null, avatar_url: null, position: [], created_at: '' },
    { id: 'anabel', username: 'anabel', first_name: 'Anabel', last_name: 'R', avatar_url: null, position: [], created_at: '' },
    { id: 'me', username: 'anaMe', first_name: null, last_name: null, avatar_url: null, position: [], created_at: '' },
  ]
  it('shows matching chats first, then people without a chat yet (never the viewer)', () => {
    const shown = searchFaces('an', faces, people, 'me')
    expect(shown.map(f => f.key)).toEqual(['c:c1', 'u:anabel'])
    expect(shown[1]).toMatchObject({ conversationId: null, userId: 'anabel', name: 'Anabel R', handle: '@anabel' })
  })
  it('shows the recent chats with no search', () => {
    expect(searchFaces('  ', faces, people, 'me')).toEqual(faces)
  })
})

describe('copy', () => {
  it('says who it went to', () => {
    expect(sentText(['Ana'])).toBe('Sent to Ana')
    expect(sentText(['Ana', 'Leo'])).toBe('Sent to Ana and Leo')
    expect(sentText(['Ana', 'Leo', 'Sam', 'Kev'])).toBe('Sent to Ana, Leo and 2 more')
  })
  it('labels Send by first name or count', () => {
    expect(sendLabel([{ key: 'a', conversationId: 'c', userId: 'a', name: 'Ana Lee', avatar: null, club: false }])).toBe('Send to Ana')
    expect(sendLabel([
      { key: 'a', conversationId: 'c', userId: 'a', name: 'Ana', avatar: null, club: false },
      { key: 'b', conversationId: 'd', userId: null, name: 'Sand Sundays', avatar: null, club: true },
    ])).toBe('Send separately')
  })
  it('keeps a text copy with the link for older builds and previews', () => {
    const text = gameMessageText('Sand 6s', GAME.event_date, 'https://vteamvolleyball.com/event/g')
    expect(text).toContain('Sand 6s')
    expect(text.endsWith('\nhttps://vteamvolleyball.com/event/g')).toBe(true)
  })
})

describe('chatGameAction', () => {
  it('joins a free open game with room right from the card', () => {
    expect(chatGameAction(GAME, 'me', BEFORE)).toEqual({ kind: 'join', label: 'Join game' })
  })
  it('sends a paid, ask-first or full game to its page', () => {
    expect(chatGameAction({ ...GAME, price: 12 }, 'me', BEFORE)).toEqual({ kind: 'open', label: 'Join · $12' })
    expect(chatGameAction({ ...GAME, requires_approval: true }, 'me', BEFORE)).toEqual({ kind: 'open', label: 'Ask to join' })
    expect(chatGameAction({ ...GAME, attending: 12 }, 'me', BEFORE)).toEqual({ kind: 'open', label: 'Join waitlist' })
  })
  it("says where the reader stands", () => {
    expect(chatGameAction({ ...GAME, my_status: 'attending' }, 'me', BEFORE).label).toBe("You're going")
    expect(chatGameAction({ ...GAME, my_status: 'waitlisted' }, 'me', BEFORE).label).toBe('On the waitlist')
    expect(chatGameAction(GAME, 'host', BEFORE)).toEqual({ kind: 'open', label: 'See game' })
  })
  it('never offers Join on a cancelled or finished game', () => {
    expect(chatGameAction({ ...GAME, cancelled_at: '2026-12-09T00:00:00Z' }, 'me', BEFORE).kind).toBe('cancelled')
    expect(chatGameAction(GAME, 'me', Date.parse('2026-12-13T00:00:00Z')).kind).toBe('over')
  })
})

describe('chatGameSpots', () => {
  it('counts what is left', () => {
    expect(chatGameSpots({ attending: 10, max_attendees: 12 })).toBe('2 spots left')
    expect(chatGameSpots({ attending: 11, max_attendees: 12 })).toBe('1 spot left')
    expect(chatGameSpots({ attending: 12, max_attendees: 12 })).toBe('Full')
    expect(chatGameSpots({ attending: 7, max_attendees: null })).toBe('7 going')
  })
})
