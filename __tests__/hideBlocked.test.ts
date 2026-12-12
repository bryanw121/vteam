import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { withoutBlocked } from '../hooks/useHideBlocked'

/**
 * App Review 1.2: blocking someone hides what they post from you everywhere,
 * not only in chat (Dec 12 2026: "Silence" hid chat messages and nothing else).
 */

jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn(), channel: jest.fn() } }))

describe('withoutBlocked', () => {
  const items = [
    { id: 1, user_id: 'amy' },
    { id: 2, user_id: 'ben' },
    { id: 3, user_id: 'ben', is_announcement: true },
  ]
  it('takes out a blocked person\'s posts but keeps host announcements', () => {
    expect(withoutBlocked(items, i => i.user_id, new Set(['ben'])).map(i => i.id)).toEqual([1, 3])
  })
  it('keeps everything when no one is blocked', () => {
    expect(withoutBlocked(items, i => i.user_id, new Set())).toBe(items)
  })
})

/**
 * Every source of comments and posts filters blocked people before a component
 * draws them, and the row components are only drawn from those sources. A new
 * screen that draws comment or post rows fails here until its list is filtered
 * and it is added below.
 */
describe('every comment and post list hides blocked people', () => {
  const ROOT = join(__dirname, '..')
  const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
  /** Where each list is read and filtered (view-model hooks and screens). */
  const SOURCES = ['hooks/event/useEventDiscussion.ts', 'app/(app)/club/[id].tsx', 'app/(app)/tournament/[id].tsx']
  /** Components that draw rows from a list one of the SOURCES filtered. */
  const DRAWN_FROM_SOURCES = [
    'components/event/DiscussionTab.tsx', 'components/EventCommentRow.tsx',
    'components/tournament/DiscussionTab.tsx', 'components/tournament/CommentRow.tsx',
    'components/club/ClubUpdates.tsx', 'components/ClubPostCard.tsx',
  ]
  const ROWS = /<(EventCommentRow|CommentRow|ClubPostCard|ClubPostCommentLine)\b/
  function files(dir: string): string[] {
    return readdirSync(join(ROOT, dir)).flatMap(name => {
      const p = join(dir, name)
      return statSync(join(ROOT, p)).isDirectory() ? files(p) : /\.tsx$/.test(name) ? [p] : []
    })
  }

  it('each source filters with useHideBlocked', () => {
    expect(SOURCES.filter(p => !read(p).includes('useHideBlocked'))).toEqual([])
  })

  it('rows are only drawn from filtered lists', () => {
    const drawing = [...files('app'), ...files('components')].filter(p => ROWS.test(read(p)))
    expect(drawing.filter(p => !DRAWN_FROM_SOURCES.includes(p) && !SOURCES.includes(p))).toEqual([])
  })
})
