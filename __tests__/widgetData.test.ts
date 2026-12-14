/** The home screen widget's content (Dec 12 2026): your next game and today's games near you, in the city's time. */
import { readFileSync } from 'fs'
import { join } from 'path'
import { widgetSnapshot, WIDGET_NEARBY_MAX } from '../utils/widgetData'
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

  it("today near you: later today in the city, soonest first, not yours, not cancelled or outside, at most two", () => {
    const later = ev('a', cityWall(2026, 12, 12, 19, 0))
    const sooner = ev('b', cityWall(2026, 12, 12, 17, 0), { max_attendees: 4, event_attendees_attending: [{ count: 4 }] } as never)
    const third = ev('c', cityWall(2026, 12, 12, 20, 0), { max_attendees: null } as never)
    const past = ev('p', cityWall(2026, 12, 12, 9, 0))
    const tomorrow = ev('t', cityWall(2026, 12, 13, 9, 0))
    const cancelled = ev('x', cityWall(2026, 12, 12, 18, 0), { cancelled_at: '2026-12-12T00:00:00Z' } as never)
    const outside = ev('o', cityWall(2026, 12, 12, 18, 0), { _external: {} } as never)
    const minee = ev('m', cityWall(2026, 12, 12, 16, 0))
    const s = widgetSnapshot([later, sooner, third, past, tomorrow, cancelled, outside, minee], [mine(minee, 'attending')], NOW)
    expect(s.nearby.map(g => g.title)).toEqual(['Game b', 'Game a'])
    expect(s.nearby).toHaveLength(WIDGET_NEARBY_MAX)
    expect(s.nearby[0]).toEqual({ title: 'Game b', time: '5:00 PM', spots: 'Waitlist', url: 'vteam:///event/b' })
    expect(s.nearby[1].spots).toBe('4 spots')
    expect(s.nearbyCount).toBe(3)
  })

  it('a game just before city midnight counts as today wherever the phone is', () => {
    const late = ev('l', cityWall(2026, 12, 12, 23, 30))
    expect(widgetSnapshot([late], [], NOW).nearby.map(g => g.title)).toEqual(['Game l'])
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
