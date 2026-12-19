/** The home screen widget's content (Dec 12 2026): your next game and today's games near you, in the city's time. */
import { readFileSync } from 'fs'
import { join } from 'path'
import { widgetSnapshot, widgetTimeline, WIDGET_NEARBY_MAX } from '../utils/widgetData'
import { cityWall } from './helpers/clock'
import type { EventWithDetails, MyUpcomingEvent } from '../types'

const NOW = cityWall(2026, 12, 12, 13, 0).getTime() // Sat, Dec 12, 1:00 PM in Chicago
const ev = (id: string, at: Date, over: Partial<EventWithDetails> = {}) =>
  ({ id, title: `Game ${id}`, event_date: at.toISOString(), location: 'Zilker', max_attendees: 8, event_attendees_attending: [{ count: 4 }], ...over }) as unknown as EventWithDetails
const mine = (e: EventWithDetails, status: MyUpcomingEvent['status']) => ({ event: e, status, waitlistPosition: null, inProgress: false }) as MyUpcomingEvent

describe('widgetSnapshot', () => {
  it('next game: the first one you are in or hosting, with a day, time, place and link', () => {
    const wait = ev('w', cityWall(2026, 12, 12, 18, 0))
    const going = ev('g', cityWall(2026, 12, 13, 19, 0), { location: 'Pease Park' })
    const s = widgetSnapshot([wait, going], [mine(wait, 'waitlisted'), mine(going, 'attending')], NOW)
    expect(s.next).toEqual({ title: 'Game g', day: 'Tomorrow', time: '7:00 PM', place: 'Pease Park', url: 'vteam:///event/g' })
  })

  it('no game: there is no next and the widget offers Events', () => {
    const s = widgetSnapshot([], [], NOW)
    expect(s.next).toBeUndefined()
    expect('next' in s).toBe(false)
    expect(s.findUrl).toBe('vteam:///')
  })

  it("today near you: later today in the city, soonest first, not yours or cancelled, at most two", () => {
    const later = ev('a', cityWall(2026, 12, 12, 19, 0))
    const sooner = ev('b', cityWall(2026, 12, 12, 17, 0), { max_attendees: 4, event_attendees_attending: [{ count: 4 }] } as never)
    const third = ev('c', cityWall(2026, 12, 12, 20, 0), { max_attendees: null } as never)
    const past = ev('p', cityWall(2026, 12, 12, 9, 0))
    const tomorrow = ev('t', cityWall(2026, 12, 13, 9, 0))
    const cancelled = ev('x', cityWall(2026, 12, 12, 18, 0), { cancelled_at: '2026-12-12T00:00:00Z' } as never)
    const outside = ev('o', cityWall(2026, 12, 12, 21, 0), { _external: { id: 's1', venue: 'Austin Sports Center' } } as never)
    const minee = ev('m', cityWall(2026, 12, 12, 16, 0))
    const s = widgetSnapshot([later, sooner, third, past, tomorrow, cancelled, outside, minee], [mine(minee, 'attending')], NOW)
    expect(s.nearby.map(g => g.title)).toEqual(['Game b', 'Game a'])
    expect(s.nearby).toHaveLength(WIDGET_NEARBY_MAX)
    expect(s.nearby[0]).toEqual({ title: 'Game b', time: '5:00 PM', spots: 'Waitlist', url: 'vteam:///event/b' })
    expect(s.nearby[1].spots).toBe('4 spots')
    expect(s.nearbyCount).toBe(4)
  })

  // Dec 14 2026: the widget said "no games" while Events listed several outside sessions (Skelly).
  // The widget lists what Events lists for today: vteam games and outside sessions; not tournaments,
  // programs, cancelled games, your own, or anything you hid.
  it('lists outside sessions like Events does, with the venue, opening their sheet on Events', () => {
    const outside = ev('o', cityWall(2026, 12, 12, 18, 0), { max_attendees: null, _external: { id: 's1', venue: 'Austin Sports Center' } } as never)
    const s = widgetSnapshot([outside], [], NOW)
    expect(s.nearby).toEqual([{ title: 'Game o', time: '6:00 PM', spots: 'Austin Sports Center', url: 'vteam:///?session=s1' }])
    expect(s.nearbyCount).toBe(1)
  })

  it('leaves out what Events leaves out: tournaments, programs, cancelled, hidden', () => {
    const at = cityWall(2026, 12, 12, 18, 0)
    const kinds = [
      ev('game', at),
      ev('outside', at, { _external: { id: 's2', venue: 'Pease' } } as never),
      ev('tournament', at, { _isTournament: true } as never),
      ev('program', at, { _program: {} } as never),
      ev('cancelled', at, { cancelled_at: '2026-12-12T00:00:00Z' } as never),
      ev('hidden', at),
    ]
    const s = widgetSnapshot(kinds, [], NOW, new Set(['hidden']))
    expect(s.nearbyCount).toBe(2)
    expect(s.nearby.map(g => g.title).sort()).toEqual(['Game game', 'Game outside'])
  })
  it('a game just before city midnight counts as today wherever the phone is', () => {
    const late = ev('l', cityWall(2026, 12, 12, 23, 30))
    expect(widgetSnapshot([late], [], NOW).nearby.map(g => g.title)).toEqual(['Game l'])
  })
})

describe('widgetTimeline', () => {
  it('starts now, drops each game as it starts, and turns the day at city midnight', () => {
    const six = ev('a', cityWall(2026, 12, 12, 18, 0))
    const tomorrow = ev('t', cityWall(2026, 12, 13, 19, 0))
    const entries = widgetTimeline([six, tomorrow], [mine(tomorrow, 'attending')], NOW)
    expect(entries[0].date.getTime()).toBe(NOW)
    expect(entries[0].props.nearby.map(g => g.title)).toEqual(['Game a'])
    expect(entries[0].props.next?.day).toBe('Tomorrow')
    const afterSix = entries.find(e => e.date.getTime() > cityWall(2026, 12, 12, 18, 0).getTime())!
    expect(afterSix.props.nearby).toEqual([])
    const midnight = entries.find(e => e.props.next?.day === 'Today')!
    expect(midnight.date.getTime()).toBe(cityWall(2026, 12, 13, 0, 0).getTime())
  })

  it('sends no two entries alike and stays small', () => {
    const many = Array.from({ length: 60 }, (_, i) => ev(String(i), new Date(NOW + (i + 1) * 20 * 60_000)))
    const entries = widgetTimeline(many, [], NOW)
    expect(entries.length).toBeLessThanOrEqual(48)
    const json = entries.map(e => JSON.stringify(e.props))
    expect(new Set(json).size).toBe(json.length)
  })

  // Dec 18 2026: the cap counted moments before dropping repeats, two per game in the feed, so on a
  // busy day the timeline stopped mid-evening: started games stayed listed and the day never turned.
  it('on a busy day, every started game still drops off and the day still turns at midnight', () => {
    const busy = Array.from({ length: 44 }, (_, i) => ev(`b${i}`, new Date(NOW + (i + 1) * 15 * 60_000)))
    const tomorrow = ev('t', cityWall(2026, 12, 13, 19, 0))
    const entries = widgetTimeline([...busy, tomorrow], [mine(tomorrow, 'attending')], NOW)
    const shownAt = (t: number) => entries.filter(e => e.date.getTime() <= t).at(-1)!.props
    for (const game of busy) {
      const start = new Date(game.event_date).getTime()
      const left = busy.filter(g => new Date(g.event_date).getTime() > start + 1000 && new Date(g.event_date).getTime() < cityWall(2026, 12, 13, 0, 0).getTime())
      if (start + 1000 < cityWall(2026, 12, 13, 0, 0).getTime()) expect(shownAt(start + 1000).nearbyCount).toBe(left.length)
    }
    expect(shownAt(cityWall(2026, 12, 13, 0, 0).getTime()).next?.day).toBe('Today')
  })

  it('past its limit, it keeps the day turning at midnight', () => {
    const packed = Array.from({ length: 120 }, (_, i) => ev(`p${i}`, new Date(NOW + (i + 1) * 5 * 60_000)))
    const tomorrow = ev('t', cityWall(2026, 12, 13, 19, 0))
    const entries = widgetTimeline([...packed, tomorrow], [mine(tomorrow, 'attending')], NOW)
    expect(entries.length).toBeLessThanOrEqual(48)
    expect(entries.some(e => e.date.getTime() === cityWall(2026, 12, 13, 0, 0).getTime() && e.props.next?.day === 'Today')).toBe(true)
  })
})


describe('widget wiring', () => {
  it("app.json's widget name is the one createWidget registers, and its layout file exists", () => {
    const app = JSON.parse(readFileSync(join(__dirname, '../app.json'), 'utf8'))
    const plugin = app.expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-widgets')
    const w = plugin[1].widgets[0]
    const src = readFileSync(join(__dirname, '..', w.ios.initialLayout), 'utf8')
    expect(src).toMatch(new RegExp(`createWidget<[^>]*>\\('${w.name}'`))
    expect(src).toMatch(/'widget'/)
    expect(w.ios.supportedFamilies).toEqual(['systemSmall', 'systemMedium'])
  })
  it('widget links use the app scheme', () => {
    const app = JSON.parse(readFileSync(join(__dirname, '../app.json'), 'utf8'))
    expect(app.expo.scheme).toBe('vteam')
  })
})
