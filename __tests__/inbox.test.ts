/**
 * The inbox on lib/query (Dec 3 2026): cursor pages of 20 newest-activity-first, one shared
 * unread count, and optimistic reads. Before, every open started empty, read 80 rows twice
 * (mount + focus) and kept its own copy per caller.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { fetchInboxPage, fetchUnreadCount, inboxKey, INBOX_PAGE, unreadKey } from '../hooks/notifications/api'
import { markPageRead } from '../hooks/notifications/rules'
import { afterCursorFilter, decodeCursor, encodeCursor } from '../utils/cursor'
import { USER_SCOPED_PREFIXES } from '../hooks/useCacheUserScope'
import type { Notification, Page } from '../types'

type Result = { data: unknown; error: unknown; count?: number | null }
type Call = { table: string; columns: string; opts?: unknown; ops: string[] }
let mockCalls: Call[]
let mockQueued: Result[]

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      select: (columns: string, opts?: unknown) => {
        const call: Call = { table, columns, opts, ops: [] }
        mockCalls.push(call)
        const chain: Record<string, unknown> = {}
        for (const op of ['eq', 'is', 'or', 'order', 'limit']) {
          chain[op] = (...args: unknown[]) => { call.ops.push(`${op}(${args.map(a => JSON.stringify(a)).join(',')})`); return chain }
        }
        chain.then = (resolve: (v: Result) => unknown, reject?: (e: unknown) => unknown) =>
          Promise.resolve(mockQueued.shift() ?? { data: [], error: null }).then(resolve, reject)
        return chain
      },
    }),
  },
}))

beforeEach(() => {
  mockCalls = []
  mockQueued = []
})

const row = (i: number, read = false): Notification => ({
  id: `n${String(i).padStart(3, '0')}`,
  user_id: 'me',
  notification_type: 'event_comment',
  title: `Row ${i}`,
  body: '',
  data: {},
  read_at: read ? '2026-12-01T00:00:00Z' : null,
  created_at: `2026-11-${String(30 - (i % 28)).padStart(2, '0')}T10:00:00Z`,
  last_activity_at: `2026-11-${String(30 - (i % 28)).padStart(2, '0')}T10:00:00Z`,
} as unknown as Notification)

describe('fetchInboxPage', () => {
  it('reads 21 rows newest activity first and hands back 20 with a cursor', async () => {
    mockQueued = [{ data: Array.from({ length: INBOX_PAGE + 1 }, (_, i) => row(i)), error: null }]
    const page = await fetchInboxPage(null)
    expect(page.items).toHaveLength(INBOX_PAGE)
    expect(page.next).not.toBeNull()
    expect(decodeCursor(page.next)).toEqual({ k: page.items[INBOX_PAGE - 1].last_activity_at, id: page.items[INBOX_PAGE - 1].id })
    expect(mockCalls[0].ops).toEqual([
      'order("last_activity_at",{"ascending":false})',
      'order("id",{"ascending":false})',
      `limit(${INBOX_PAGE + 1})`,
    ])
  })

  it('the next page starts after the cursor, and the last page has none', async () => {
    mockQueued = [{ data: [row(1)], error: null }]
    const page = await fetchInboxPage(encodeCursor({ k: '2026-11-20T10:00:00Z', id: 'n050' }))
    expect(page.next).toBeNull()
    expect(mockCalls[0].ops[0]).toBe(`or(${JSON.stringify(afterCursorFilter('last_activity_at', { k: '2026-11-20T10:00:00Z', id: 'n050' }, 'desc'))})`)
  })

  it('throws what the server refused', async () => {
    mockQueued = [{ data: null, error: new Error('JWT expired') }]
    await expect(fetchInboxPage(null)).rejects.toThrow('JWT expired')
  })
})

describe('fetchUnreadCount', () => {
  it('counts unread rows without reading them', async () => {
    mockQueued = [{ data: null, error: null, count: 4 }]
    expect(await fetchUnreadCount()).toBe(4)
    expect(mockCalls[0].opts).toEqual({ count: 'exact', head: true })
    expect(mockCalls[0].ops).toEqual(['is("read_at",null)'])
  })
})

describe('markPageRead', () => {
  const page: Page<Notification> = { items: [row(1), row(2, true), row(3)], next: 'x' }

  it('marks the given rows and says how many were unread', () => {
    const { page: next, newlyRead } = markPageRead(page, new Set(['n001', 'n002']), 'now')
    expect(newlyRead).toBe(1)
    expect(next?.items.map(n => n.read_at)).toEqual(['now', '2026-12-01T00:00:00Z', null])
    expect(next?.next).toBe('x')
  })

  it('marks every row for Read all, and leaves the page alone when nothing changes', () => {
    expect(markPageRead(page, null, 'now').newlyRead).toBe(2)
    const same = markPageRead(page, new Set(['n002']), 'now')
    expect(same.page).toBe(page)
    expect(same.newlyRead).toBe(0)
    expect(markPageRead(undefined, null, 'now')).toEqual({ page: undefined, newlyRead: 0 })
  })
})

describe('the inbox follows lib/query', () => {
  it('keys are per viewer and user-scoped; guests read nothing', () => {
    expect(inboxKey(null)).toBeNull()
    expect(unreadKey(null)).toBeNull()
    expect(inboxKey('me')).toBe('notifications:list:me')
    expect(unreadKey('me')).toBe('notifications:unread:me')
    expect(USER_SCOPED_PREFIXES).toContain('notifications')
  })

  it('no hand-rolled server state left in the hook or the screen', () => {
    const hook = readFileSync(join(__dirname, '..', 'hooks', 'useNotifications.ts'), 'utf8')
    expect(hook).not.toMatch(/useState|lastFetchedAt|\.limit\(80\)/)
    const screen = readFileSync(join(__dirname, '..', 'app', '(app)', 'notifications.tsx'), 'utf8')
    expect(screen).toMatch(/<ScreenState/)
    expect(screen).toMatch(/<LoadMore/)
    expect(screen).not.toMatch(/#[0-9A-Fa-f]{6}/)
  })
})
