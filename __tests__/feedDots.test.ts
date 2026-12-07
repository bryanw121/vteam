/**
 * Calendar dots and the feed agree (Dec 7 2026: the day picker dotted every day while the feed,
 * under a Type or Surface filter, had nothing on some of them). The dots are counted from the
 * feed's own sections; this holds that for every filter, and keeps the screen on that path.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { buildFeedSections, dotEvents } from '../utils/feedSections'
import { buildMarkedDates } from '../utils/calendarWeeks'
import { normalizeExternalSessions } from '../utils/feedItems'
import { cityWall } from './helpers/clock'
import type { EventWithDetails, ExternalSession, FeedFilter, FeedSectionOptions, SurfaceFilter } from '../types'

const at = (d: number, h = 18) => cityWall(2026, 12, d, h).toISOString()
const tag = (name: string) => ({ tags: { id: name, name, category: 'event_type' } })
const ev = (id: string, date: string, f: Partial<EventWithDetails> = {}) =>
  ({ id, event_date: date, event_tags: [], surface: 'indoor', ...f }) as unknown as EventWithDetails

const session = (id: string, day: number, region: string, surface: ExternalSession['surface']): ExternalSession => ({
  id, source_id: 'reclub', title: 'Coed', venue: 'Gym', city: null, surface, session_type: 'Open play', level: null, price: null,
  starts_at: at(day), ends_at: null, signup_url: 'https://reclub.co/m/x', signup_label: null, note: null, region, verified_at: '2026-12-06',
})

const events = [
  ev('open', at(7), { event_tags: [tag('Open Play')] } as Partial<EventWithDetails>),
  ev('cup', at(8), { event_tags: [tag('Tournament')], surface: 'grass' } as Partial<EventWithDetails>),
  ev('hidden', at(9)),
  ...normalizeExternalSessions([session('a', 10, 'austin', 'sand'), session('d', 11, 'dallas', 'indoor'), session('b', 12, 'austin', 'indoor')]),
]

const dotDays = (opts: FeedSectionOptions) => {
  const { sections, hiddenItemIds } = buildFeedSections(events, opts)
  const marks = buildMarkedDates(dotEvents(sections, hiddenItemIds), '2026-12-01')
  return Object.keys(marks).filter(d => marks[d].marked).sort()
}
const feedDays = (opts: FeedSectionOptions) => {
  const { sections, hiddenItemIds } = buildFeedSections(events, opts)
  return sections.filter(s => s.data.some(e => !hiddenItemIds.has(e.id))).map(s => s.date).sort()
}

describe('calendar dots are the feed\'s days', () => {
  const filters: FeedFilter[] = ['all', 'open_play', 'tournament']
  const surfaces: SurfaceFilter[] = ['any', 'sand', 'indoor', 'grass']
  for (const filter of filters) for (const surface of surfaces) for (const revealed of [new Set<string>(), new Set(['2026-12'])]) {
    it(`${filter} · ${surface}${revealed.size ? ' · hidden shown' : ''}`, () => {
      const opts: FeedSectionOptions = { filter, surface, region: 'austin', isHidden: e => e.id === 'hidden', revealed }
      expect(dotDays(opts)).toEqual(feedDays(opts))
    })
  }

  it('the Events screen counts dots from the feed sections', () => {
    const src = readFileSync(join(__dirname, '..', 'app/(app)/(tabs)/(main)/index.tsx'), 'utf8')
    expect(src).toMatch(/buildMarkedDates\(dotEvents\(sections, hiddenItemIds\)/)
  })
})
