/**
 * Inbox day sections and short times (#692). Days are the city's (America/Chicago by default),
 * whatever zone the tests run in (`npm run test:tz`), and a page boundary inside a day never
 * repeats that day's header.
 */
import { inboxBucket, inboxSectionLabel, inboxSections, inboxTimeLabel } from '../utils/notificationUtils'
import { setCityTimeZone } from '../utils/cityTime'
import { cityWall } from './helpers/clock'
import type { NotificationItem } from '../types'

const NOW = cityWall(2026, 12, 12, 13, 0) // Sat, Dec 12, 1:00 PM in Chicago
const item = (id: string, at: Date, read = false) =>
  ({ id, notification_type: 'event_reminder', title: id, body: '', data: {}, created_at: at.toISOString(), read_at: read ? at.toISOString() : null }) as unknown as NotificationItem

afterEach(() => setCityTimeZone(null))

describe('inboxBucket', () => {
  it('uses the city calendar day, not 24-hour windows', () => {
    expect(inboxBucket(cityWall(2026, 12, 12, 0, 1).toISOString(), NOW)).toBe('today')
    expect(inboxBucket(cityWall(2026, 12, 11, 23, 59).toISOString(), NOW)).toBe('yesterday')
    expect(inboxBucket(cityWall(2026, 12, 11, 0, 0).toISOString(), NOW)).toBe('yesterday')
    expect(inboxBucket(cityWall(2026, 12, 10, 23, 0).toISOString(), NOW)).toBe('week')
    expect(inboxBucket(cityWall(2026, 12, 6, 9, 0).toISOString(), NOW)).toBe('week')
    expect(inboxBucket(cityWall(2026, 12, 5, 9, 0).toISOString(), NOW)).toBe('earlier')
  })

  it('a row a minute before city midnight is yesterday even when the phone says today', () => {
    // 11:59 PM Friday in Chicago is already Saturday in UTC and Tokyo.
    const late = cityWall(2026, 12, 11, 23, 59)
    expect(inboxBucket(late.toISOString(), cityWall(2026, 12, 12, 0, 5))).toBe('yesterday')
  })

  it('follows the viewer\'s city when it changes', () => {
    setCityTimeZone('America/Los_Angeles')
    // 1:30 AM Sat in Chicago is 11:30 PM Fri in Los Angeles.
    const at = cityWall(2026, 12, 12, 1, 30)
    expect(inboxBucket(at.toISOString(), NOW)).toBe('yesterday')
  })

  it('a future or bad timestamp never crashes', () => {
    expect(inboxBucket(new Date(NOW.getTime() + 60_000).toISOString(), NOW)).toBe('today')
    expect(inboxBucket('nope', NOW)).toBe('earlier')
  })
})

describe('inboxTimeLabel', () => {
  it('minutes and hours today, weekday this week, a dated day before that', () => {
    expect(inboxTimeLabel(new Date(NOW.getTime() - 20_000).toISOString(), NOW)).toBe('now')
    expect(inboxTimeLabel(new Date(NOW.getTime() - 5 * 60_000).toISOString(), NOW)).toBe('5m')
    expect(inboxTimeLabel(new Date(NOW.getTime() - 3 * 3600_000).toISOString(), NOW)).toBe('3h')
    expect(inboxTimeLabel(cityWall(2026, 12, 11, 9, 0).toISOString(), NOW)).toBe('Fri')
    expect(inboxTimeLabel(cityWall(2026, 12, 8, 9, 0).toISOString(), NOW)).toBe('Tue')
    expect(inboxTimeLabel(cityWall(2026, 11, 29, 9, 0).toISOString(), NOW)).toBe('Sun, Nov 29')
    expect(inboxTimeLabel('nope', NOW)).toBe('')
  })
})

describe('inboxSections', () => {
  const rows = [
    item('a', cityWall(2026, 12, 12, 12, 0)),
    item('b', cityWall(2026, 12, 12, 9, 0), true),
    item('c', cityWall(2026, 12, 11, 20, 0)),
    item('d', cityWall(2026, 12, 9, 20, 0), true),
    item('e', cityWall(2026, 11, 20, 20, 0), true),
  ]

  it('groups newest first, one header per day, empty days left out', () => {
    const s = inboxSections(rows, NOW)
    expect(s.map(x => x.key)).toEqual(['today', 'yesterday', 'week', 'earlier'])
    expect(s.map(x => x.data.map(i => i.id))).toEqual([['a', 'b'], ['c'], ['d'], ['e']])
    expect(inboxSectionLabel(s[0])).toBe('Today · 1 new')
    expect(inboxSectionLabel(s[1])).toBe('Yesterday')
  })

  it('a second page that starts mid-day adds to that day instead of repeating its header', () => {
    const page1 = rows.slice(0, 1)
    const page2 = rows.slice(1)
    const s = inboxSections([...page1, ...page2], NOW)
    expect(s.filter(x => x.key === 'today')).toHaveLength(1)
    expect(s.find(x => x.key === 'today')!.data).toHaveLength(2)
  })

  it('sections and rows come out newest first even when rows arrive out of order', () => {
    const shuffled = [rows[3], rows[0], rows[4], rows[2], rows[1]]
    const s = inboxSections(shuffled, NOW)
    expect(s.map(x => x.key)).toEqual(['today', 'yesterday', 'week', 'earlier'])
    expect(s.flatMap(x => x.data.map(i => i.id))).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('a grouped row goes by its latest activity, not when it was first written', () => {
    const bumped = { ...item('g', cityWall(2026, 12, 9, 8, 0)), last_activity_at: cityWall(2026, 12, 12, 12, 30).toISOString() } as NotificationItem
    const s = inboxSections([...rows, bumped], NOW)
    expect(s[0].data.map(i => i.id)).toEqual(['g', 'a', 'b'])
  })

  it('the bell dropdown keeps only Today and Earlier', () => {
    const s = inboxSections(rows, NOW, true)
    expect(s.map(x => x.title)).toEqual(['Today', 'Earlier'])
    expect(s[1].data.map(i => i.id)).toEqual(['c', 'd', 'e'])
  })

  it('Today with nothing new is just "Today"', () => {
    const s = inboxSections([item('b', cityWall(2026, 12, 12, 9, 0), true)], NOW)
    expect(inboxSectionLabel(s[0])).toBe('Today')
  })
})
