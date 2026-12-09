import { chatGameFromRow, type ChatGameRow } from '../hooks/chat/useChatGame'

jest.mock('../lib/supabase', () => ({ supabase: {} }))

/** #643: the card is built the same way from its own read and from the messages read's embed. */
test('a game row becomes the card, with the viewer\'s status', () => {
  const row = { id: 'e1', title: 'Pepper', event_attendees_attending: [{ count: 5 }] } as unknown as ChatGameRow
  expect(chatGameFromRow(row, 'attending')).toMatchObject({ id: 'e1', attending: 5, my_status: 'attending' })
  expect(chatGameFromRow(row, undefined)).toMatchObject({ attending: 5, my_status: null })
  expect(chatGameFromRow(row, 'denied').my_status).toBeNull()
  expect('event_attendees_attending' in chatGameFromRow(row, null)).toBe(false)
})
