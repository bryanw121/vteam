import { chatTimeLabel, lastOfRuns, timeHeaders, TIME_GAP_MS } from '../utils/chatTimeline'
import { cityWall } from './helpers/clock'

const now = cityWall(2026, 12, 8, 17, 0) // Tue, Dec 8 2026, 5 PM in Austin
const at = (d: Date, min = 0) => new Date(d.getTime() + min * 60_000).toISOString()

describe('one time per stretch of chat', () => {
  it('shows a time on the first message, after a 15-minute gap and on a new day only', () => {
    const t0 = cityWall(2026, 12, 7, 23, 50)
    // newest first, as the room holds them
    const msgs = [
      { id: 'f', created_at: at(t0, 60) }, // gap of 40 min → new stretch
      { id: 'e', created_at: at(t0, 20) }, // after midnight → new day
      { id: 'd', created_at: at(t0, 5) },
      { id: 'c', created_at: at(t0, 2) },
      { id: 'b', created_at: at(t0, 1) },
      { id: 'a', created_at: at(t0, 0) }, // first loaded
    ]
    const h = timeHeaders(msgs, now)
    expect([...h.keys()].sort()).toEqual(['a', 'e', 'f'])
    expect(h.get('a')).toBe('Yesterday 11:50 PM')
    expect(h.get('e')).toBe('Today 12:10 AM')
  })

  it('keeps a quick back-and-forth under one time', () => {
    const t0 = cityWall(2026, 12, 8, 16, 0)
    const msgs = Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, created_at: at(t0, 10 - i) }))
    expect(timeHeaders(msgs, now).size).toBe(1)
    expect(TIME_GAP_MS).toBe(15 * 60_000)
  })

  it('names the day: this week by weekday, older with the date, other years with the year', () => {
    expect(chatTimeLabel(cityWall(2026, 12, 5, 19, 10), now)).toBe('Sat 7:10 PM')
    expect(chatTimeLabel(cityWall(2026, 11, 28, 19, 10), now)).toBe('Sat, Nov 28 · 7:10 PM')
    expect(chatTimeLabel(cityWall(2025, 11, 29, 9, 5), now)).toBe('Sat, Nov 29, 2025 · 9:05 AM')
  })
})

describe('runs of messages (the picture sits beside the last)', () => {
  it('ends a run at the newest message, a change of sender and a new time line', () => {
    const t0 = cityWall(2026, 12, 8, 16, 0)
    const msgs = [ // newest first
      { id: 'e', sender_id: 'ana', created_at: at(t0, 40) }, // newest
      { id: 'd', sender_id: 'ana', created_at: at(t0, 3) }, // e starts a new time line
      { id: 'c', sender_id: 'me', created_at: at(t0, 2) },
      { id: 'b', sender_id: 'ana', created_at: at(t0, 1) },
      { id: 'a', sender_id: 'ana', created_at: at(t0, 0) }, // b follows: same run
    ]
    const ends = lastOfRuns(msgs, timeHeaders(msgs, now))
    expect([...ends].sort()).toEqual(['b', 'c', 'd', 'e'])
  })
})
