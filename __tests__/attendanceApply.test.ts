import { applySelf, chatCardWith, selfStatusOf, withMyAttendance } from '../lib/attendance'
import { getQueryData, removeAllQueries, setQueryData } from '../lib/query'
import { feedMonthKey, feedState } from '../hooks/feed/state'
import { chatGameKey } from '../hooks/chat/chatGameKey'
import type { ChatGameEvent, EventWithDetails } from '../types'

jest.mock('../lib/supabase', () => ({ supabase: {} }))

const ev = (over: Partial<EventWithDetails> = {}) =>
  ({ id: 'e1', my_attendance: [], event_attendees_attending: [{ count: 3 }], ...over }) as unknown as EventWithDetails
const card = (over: Partial<ChatGameEvent> = {}) => ({ id: 'e1', attending: 3, my_status: null, ...over }) as unknown as ChatGameEvent

beforeEach(() => {
  removeAllQueries()
  feedState.requestedMonths = ['2026-12']
})

test('a join shows on the feed card and the chat card, and rolls back from both (#642)', () => {
  const month = feedMonthKey('2026-12')
  setQueryData(month, [ev(), ev({ id: 'e2' })])
  setQueryData(chatGameKey('e1', 'u1'), card())
  const undo = applySelf('e1', 'u1', 'attending')
  const feed = getQueryData<EventWithDetails[]>(month)!
  expect(feed[0].my_attendance).toEqual([{ user_id: 'u1', status: 'attending' }])
  expect(feed[0].event_attendees_attending).toEqual([{ count: 4 }])
  expect(feed[1].my_attendance).toEqual([])
  expect(getQueryData<ChatGameEvent>(chatGameKey('e1', 'u1'))).toMatchObject({ my_status: 'attending', attending: 4 })
  undo()
  expect(getQueryData<EventWithDetails[]>(month)![0].event_attendees_attending).toEqual([{ count: 3 }])
  expect(getQueryData<ChatGameEvent>(chatGameKey('e1', 'u1'))).toMatchObject({ my_status: null, attending: 3 })
})

test('leaving and waitlisting keep the counts right', () => {
  expect(chatCardWith(card({ my_status: 'attending', attending: 4 }), null)).toMatchObject({ my_status: null, attending: 3 })
  expect(chatCardWith(card(), 'waitlisted')).toMatchObject({ my_status: 'waitlisted', attending: 3 })
  const going = ev({ my_attendance: [{ user_id: 'u1', status: 'attending' }] as EventWithDetails['my_attendance'] })
  expect(withMyAttendance(going, 'u1', null).event_attendees_attending).toEqual([{ count: 2 }])
})

test('the saved status is read from the row', () => {
  expect(selfStatusOf(null)).toBeNull()
  expect(selfStatusOf({ status: null })).toBe('attending')
  expect(selfStatusOf({ status: 'waitlisted' })).toBe('waitlisted')
  expect(selfStatusOf({ status: 'denied' })).toBeNull()
})
