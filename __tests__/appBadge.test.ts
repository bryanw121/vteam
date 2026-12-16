import { readFileSync } from 'fs'
import { join } from 'path'
import { badgeCount, presentedToClear } from '../utils/appBadge'
import { foregroundPushShows } from '../utils/pushForeground'

/**
 * Dec 8 2026: a chat push stayed on the lock screen and set the icon to 1 after the message was
 * read, because nothing in the app cleared either. These hold the rules and the wiring.
 */
const p = (identifier: string, data: Record<string, unknown>) => ({ request: { identifier, content: { data } } })
const presented = [
  p('a', { conversation_id: 'c1' }),
  p('b', { conversation_id: 'c2' }),
  p('c', { notification_id: 'n1', notification_type: 'cheer' }),
  p('d', { notification_id: 'n2', conversation_id: 'c1', notification_type: 'club_post' }),
]

test('badge is unread chats plus unread inbox rows', () => {
  expect(badgeCount(2, 3)).toBe(5)
  expect(badgeCount(0, undefined)).toBe(0)
  expect(badgeCount(-1, NaN)).toBe(0)
})

test('reading a chat clears only its chat pushes', () => {
  expect(presentedToClear(presented, { conversationId: 'c1' })).toEqual(['a'])
})

test('reading inbox rows clears their pushes; read all clears every inbox push', () => {
  expect(presentedToClear(presented, { notificationIds: new Set(['n1']) })).toEqual(['c'])
  expect(presentedToClear(presented, { notificationIds: null })).toEqual(['c', 'd'])
})

test('no banner for the chat on screen; banners for everything else', () => {
  const open = (id: string) => id === 'c1'
  expect(foregroundPushShows({ conversation_id: 'c1' }, open)).toBe(false)
  expect(foregroundPushShows({ conversation_id: 'c2' }, open)).toBe(true)
  expect(foregroundPushShows({ notification_id: 'n', conversation_id: 'c1' }, open)).toBe(true)
  expect(foregroundPushShows(undefined, open)).toBe(true)
})

test('reads clear pushes, the badge follows unread, and the phone never adds its own count', () => {
  const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8')
  expect(read('hooks/useConversations.ts')).toMatch(/markConversationReadLocally\(userId, conversationId\)\n\s+void clearReadPushes\(\{ conversationId \}\)/)
  expect(read('hooks/useNotifications.ts')).toMatch(/clearReadPushes\(\{ notificationIds: ids \}\)/)
  expect(read('app/(app)/_layout.tsx')).toMatch(/<AppBadgeSync \/>/)
  expect(read('utils/pushNotifications.ts')).toMatch(/shouldSetBadge: false/)
})

test('signing out on a phone deletes its push token and clears the badge', () => {
  const src = readFileSync(join(__dirname, '..', 'utils/pushNotifications.ts'), 'utf8')
  const forget = src.slice(src.indexOf('export async function forgetWebPushToken'))
  expect(forget).toMatch(/deletePushToken\(token\)/)
  const api = readFileSync(join(__dirname, '..', 'hooks/notifications/api.ts'), 'utf8')
  expect(api).toMatch(/from\('push_tokens'\)\.delete\(\)\.eq\('token', token\)/)
  expect(forget).toMatch(/setBadgeCountAsync\(0\)/)
})
