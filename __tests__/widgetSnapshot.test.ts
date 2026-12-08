/**
 * The iPhone widget's words (utils/widgetSnapshot.ts): next game, else what's on near you today,
 * in the city's clock, with a timeline that turns "in 2 days" into "tomorrow" by itself.
 */
import { timelineKey, widgetPropsAt, widgetTimeline, type WidgetInput } from '../utils/widgetSnapshot'
import { cityWallInstant } from '../utils/cityTime'
import { WIDGET_EMPTY_PROPS } from '../constants/widget'
import type { EventWithDetails } from '../types'

const TZ = 'America/Chicago'
const at = (d: number, h: number, m = 0) => cityWallInstant(2026, 12, d, h, m, TZ).getTime()
const ME = 'me'

function ev(over: Partial<EventWithDetails> & { id: string; start: number }): EventWithDetails {
  const { start, ...rest } = over
  return {
    title: 'Sand 6s', event_date: new Date(start).toISOString(), duration_minutes: 120, max_attendees: 12,
    location: 'Pflugerville Sand Courts', surface: 'sand', cancelled_at: null, created_by: 'host',
    event_attendees_attending: [{ count: 10 }], my_attendance: [],
    ...rest,
  } as unknown as EventWithDetails
}

const mine = (id: string, start: number, extra: Partial<EventWithDetails> = {}) =>
  ev({ id, start, my_attendance: [{ user_id: ME, status: 'attending' }], ...extra })

const input = (events: EventWithDetails[], timeZone = TZ, cityName = 'Austin'): WidgetInput => ({ events, userId: ME, cityName, timeZone })

describe('widgetPropsAt', () => {
  it('shows the next game in the city clock, with weekday, spots and how soon', () => {
    const p = widgetPropsAt(input([mine('g1', at(12, 18, 30))]), at(10, 9))
    expect(p.label).toBe('Your next game')
    expect(p.game).toMatchObject({
      url: 'vteam://event/g1', title: 'Sand 6s', when: 'Sat, Dec 12 · 6:30 PM', weekday: 'SAT', clock: '6:30', meridiem: 'PM',
      surface: 'Sand', place: 'Pflugerville Sand Courts', goingLabel: '10/12 going', spotsLabel: '2 spots left', soon: 'in 2 days', countdown: '2d',
    })
    expect(p.game!.fill).toBeCloseTo(10 / 12)
  })

  it('says tomorrow, today, hours, and now', () => {
    const e = [mine('g1', at(12, 18, 30))]
    expect(widgetPropsAt(input(e), at(11, 9)).game!.soon).toBe('tomorrow')
    expect(widgetPropsAt(input(e), at(12, 9)).game).toMatchObject({ soon: 'today', countdown: '9h' })
    expect(widgetPropsAt(input(e), at(12, 18, 0)).game!.countdown).toBe('Soon')
    expect(widgetPropsAt(input(e), at(12, 19)).game).toMatchObject({ soon: 'now', countdown: 'Now' })
  })

  it('uses the city zone, not the phone: the same game reads in Los Angeles time for an LA viewer', () => {
    const p = widgetPropsAt(input([mine('g1', at(12, 18, 30))], 'America/Los_Angeles', 'Los Angeles'), at(10, 9))
    expect(p.game!.when).toBe('Sat, Dec 12 · 4:30 PM')
  })

  it('labels hosting and waitlist, and skips games the viewer is not in', () => {
    expect(widgetPropsAt(input([ev({ id: 'h', start: at(12, 18), created_by: ME })]), at(10, 9)).label).toBe("You're hosting")
    expect(widgetPropsAt(input([mine('w', at(12, 18), { my_attendance: [{ user_id: ME, status: 'waitlisted' }] })]), at(10, 9)).label).toBe('On the waitlist')
    expect(widgetPropsAt(input([ev({ id: 'other', start: at(12, 18) })]), at(10, 9)).hasGame).toBe(false)
  })

  it('full and unlimited games', () => {
    expect(widgetPropsAt(input([mine('f', at(12, 18), { event_attendees_attending: [{ count: 12 }] } as never)]), at(10, 9)).game!.spotsLabel).toBe('Full')
    expect(widgetPropsAt(input([mine('u', at(12, 18), { max_attendees: null })]), at(10, 9)).game).toMatchObject({ goingLabel: '10 going', fill: 0 })
  })

  it('with no game, counts what is still on today around the city', () => {
    const events = [
      ev({ id: 'a', start: at(10, 20), title: 'Indoor 6s' }),
      ev({ id: 'b', start: at(10, 18), title: 'Grass 4s' }),
      ev({ id: 'past', start: at(10, 8) }),
      ev({ id: 'tomorrow', start: at(11, 18) }),
      ev({ id: 'gone', start: at(10, 19), cancelled_at: '2026-12-01T00:00:00Z' }),
    ]
    const p = widgetPropsAt(input(events), at(10, 9))
    expect(p.hasGame).toBe(false)
    expect(p.label).toBe('Games near you today')
    expect(p.nearby).toEqual({ url: 'vteam://', headline: '2 games around Austin', detail: 'First at 6:00 PM · Grass 4s' })
    expect(widgetPropsAt(input(events), at(10, 21)).nearby.headline).toBe('No more games today')
  })
})

describe('widgetTimeline', () => {
  const e = [mine('g1', at(12, 18, 30)), mine('g2', at(14, 10))]
  const t = widgetTimeline(input(e), at(10, 9))

  it('starts now, is sorted, and stays small', () => {
    expect(t[0].date.getTime()).toBe(at(10, 9))
    expect(t.map(x => x.date.getTime())).toEqual([...t].map(x => x.date.getTime()).sort((a, b) => a - b))
    expect(t.length).toBeLessThanOrEqual(80)
  })

  it('turns over at the city midnight and moves to the next game when one ends', () => {
    const atMs = (ms: number) => t.filter(x => x.date.getTime() <= ms).pop()!.props
    expect(atMs(at(11, 0, 1)).game!.soon).toBe('tomorrow')
    expect(atMs(at(12, 20)).game!.title).toBe('Sand 6s')
    expect(atMs(at(12, 20, 31)).game!.url).toBe('vteam://event/g2')
  })

  it('a later replan of the same games has the same key', () => {
    expect(timelineKey(widgetTimeline(input(e), at(10, 9)))).toBe(timelineKey(t))
  })
})

/**
 * The props are saved in UserDefaults through expo-widgets, and a null (or undefined) there makes
 * iOS abort the app at launch (Dec 8 2026: `game: null` in the first version crashed the app on
 * open in CI's iPhone run). Everything the widget is ever handed must be a property list.
 */
describe('props are property-list safe (no null anywhere)', () => {
  const nulls = (v: unknown, path = 'props'): string[] => {
    if (v === null || v === undefined) return [path]
    if (Array.isArray(v)) return v.flatMap((x, i) => nulls(x, `${path}[${i}]`))
    if (typeof v === 'object') return Object.entries(v as object).flatMap(([k, x]) => nulls(x, `${path}.${k}`))
    if (typeof v === 'number' && !Number.isFinite(v)) return [path]
    return []
  }
  const events = [
    mine('g1', at(12, 18, 30), { location: null, surface: null, max_attendees: null } as never),
    ev({ id: 'x', start: at(10, 20), location: null, surface: null } as never),
  ]
  it('the fresh-install props', () => expect(nulls(WIDGET_EMPTY_PROPS)).toEqual([]))
  it('every timeline entry, with and without a game and with blank fields', () => {
    for (const evs of [events, [], [events[1]]]) {
      for (const e of widgetTimeline(input(evs), at(10, 9))) expect(nulls(e.props)).toEqual([])
    }
  })
  it('a signed-out viewer', () => {
    expect(nulls(widgetPropsAt({ events, userId: null, cityName: 'Austin', timeZone: TZ }, at(10, 9)))).toEqual([])
  })
})
