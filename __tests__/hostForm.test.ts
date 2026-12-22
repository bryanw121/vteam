/** #188 part 1: the host form's pure core, without the screen. */
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn() } }))

import { emptyForm, eventColumns, formWithTemplate, recentVenuesFrom, eventDates, formFromEvent, formFromParams, hostFormProblems, placeToFind, withPlace, formStart } from '../utils/hostForm'
import { HOST_FORM_ERRORS as E } from '../constants/hostFormErrors'
import { fromCityWall, setCityTimeZone } from '../utils/cityTime'
import { gameInFeedRegion } from '../utils/feedRegion'
import { saveEventArgs } from '../hooks/host/useSaveEvent'
import { localDate } from './helpers/clock'
import type { CreateEventForm, EventEditSource, HostFormCheck, HostRecurrence } from '../types'

const NOW = localDate(2026, 11, 13, 18, 2)
const base = emptyForm(NOW)
const single: HostRecurrence = { enabled: false, days: [], cadence: 'weekly', endDate: localDate(2026, 12, 31) }
const form = (f: Partial<CreateEventForm> = {}): CreateEventForm => ({ ...base, title: 'Tuesday 6s', ...f })

describe('emptyForm', () => {
  it('a new game starts at the next full hour at least an hour away, never now', () => {
    // 6:02 PM in the city → 8 PM; on the hour → exactly an hour later; late at night → the next day.
    const start = (now: string) => formStart(emptyForm(new Date(now))).toISOString()
    expect(start('2026-12-22T00:02:00Z')).toBe('2026-12-22T02:00:00.000Z')
    expect(start('2026-12-22T00:00:00Z')).toBe('2026-12-22T01:00:00.000Z')
    expect(start('2026-12-22T05:30:00Z')).toBe('2026-12-22T07:00:00.000Z')
    expect(base).toMatchObject({ title: '', maxAttendees: 18, priceText: '', surface: null, requiresApproval: false })
  })
})

describe('formFromParams', () => {
  it('takes Book a court’s venue, surface and cap', () => {
    const f = formFromParams(base, { location: 'Zilker Park', surface: 'sand', maxAttendees: '12' }, NOW.getTime())
    expect(f).toMatchObject({ location: 'Zilker Park', surface: 'sand', maxAttendees: 12 })
  })

  it('ignores a bad cap, an unknown surface and a past date', () => {
    const f = formFromParams(base, { maxAttendees: '0', surface: 'ice', date: '2020-01-01T00:00:00Z' }, NOW.getTime())
    expect(f).toMatchObject({ maxAttendees: 18, surface: null, date: base.date })
  })

  it('takes a club poll’s winning time and question, trimmed and capped', () => {
    const when = new Date(Math.ceil((NOW.getTime() + 86_400_000) / 60_000) * 60_000).toISOString()
    const f = formFromParams(base, { date: when, title: `  ${'x'.repeat(120)} ` }, NOW.getTime())
    // The form keeps the city's wall clock (#527); the instant it stands for is the poll's time.
    expect(formStart(f).toISOString()).toBe(when)
    expect(f.title).toHaveLength(100)
    expect(formFromParams(base, { location: 'y'.repeat(250) }, NOW.getTime()).location).toHaveLength(200)
  })
})

describe('formFromEvent', () => {
  it('maps an event row for editing', () => {
    const row = {
      title: 'Sand 4s', description: null, location: 'Zilker', latitude: 30.26, longitude: -97.77,
      event_date: '2026-11-20T00:00:00.000Z', duration_minutes: null, max_attendees: 8, price: 5.5,
      venmo_handle: 'ana', requires_approval: null, surface: 'sand',
    } as unknown as EventEditSource
    expect(formFromEvent(row)).toMatchObject({
      description: '', locationLatitude: 30.26, durationMinutes: base.durationMinutes, priceText: '5.50',
      venmoHandle: 'ana', requiresApproval: false, surface: 'sand',
    })
    // A stored 0 is a free game, not Venmo with no amount.
    expect(formFromEvent({ ...row, price: 0 }).priceText).toBe('')
  })
})

describe('eventDates / hostFormProblem', () => {
  it('is one game unless Repeat is on', () => {
    expect(eventDates(form(), single)).toHaveLength(1)
    const weekly = { ...single, enabled: true, days: [form().date.getDay()], endDate: localDate(2026, 12, 4) }
    expect(eventDates(form(), weekly).length).toBeGreaterThan(1)
  })

})

describe('hostFormProblems (Dec 21 2026: each of these used to publish)', () => {
  const nowMs = fromCityWall(NOW).getTime()
  const at = { locationLatitude: 30.26, locationLongitude: -97.77 }
  const later = localDate(2027, 1, 9, 19, 0)
  const good = form({ location: 'Zilker', ...at, date: later })
  const check = (o: Partial<HostFormCheck> = {}): HostFormCheck => ({ isEdit: false, nowMs, payMode: 'free', hasProduct: false, ...o })
  const problems = (f: Partial<CreateEventForm> = {}, r: HostRecurrence = single, o: Partial<HostFormCheck> = {}) =>
    hostFormProblems({ ...good, ...f }, r, check(o)).map(p => [p.field, p.message])

  it('a filled-in game has none', () => {
    expect(problems()).toEqual([])
    expect(problems({ priceText: '5.50' }, single, { payMode: 'venmo' })).toEqual([])
    expect(problems({ priceText: '12' }, single, { payMode: 'squarespace', hasProduct: true })).toEqual([])
  })

  it('a paid game never goes out free: Venmo needs an amount, Squarespace a product', () => {
    for (const priceText of ['', '.', '0', '0.00']) expect(problems({ priceText }, single, { payMode: 'venmo' })).toEqual([['price', E.venmoPrice]])
    expect(problems({ priceText: '10-15' }, single, { payMode: 'venmo' })).toEqual([['price', 'Type one amount, like 5.50.']])
    expect(problems({}, single, { payMode: 'squarespace' })).toEqual([['price', E.product]])
    // An edit is held to it too.
    expect(problems({}, single, { payMode: 'venmo', isEdit: true })).toEqual([['price', E.venmoPrice]])
  })

  it('needs a start that has not passed, in the city, for a new game only', () => {
    expect(problems({ date: localDate(2026, 11, 13, 17, 0) })).toEqual([['date', E.past]])
    expect(problems({ date: localDate(2026, 11, 13, 17, 0) }, single, { isEdit: true })).toEqual([])
  })

  it('needs a place that is on the map, for a new game only', () => {
    const nowhere = { location: '', locationLatitude: null, locationLongitude: null }
    expect(problems(nowhere)).toEqual([['location', E.place]])
    expect(problems({ ...nowhere, location: 'Butler Park' })).toEqual([['location', E.placeAgain]])
    expect(problems({ ...nowhere, location: 'Butler Park' }, single, { isEdit: true })).toEqual([])
  })

  it('Repeat needs 1 to 52 games', () => {
    const weekly = (endDate: Date): HostRecurrence => ({ ...single, enabled: true, endDate })
    expect(problems({}, weekly(localDate(2027, 1, 2)))).toEqual([['repeat', E.repeatEnd]])
    expect(problems({}, weekly(localDate(2028, 1, 1)))).toEqual([])
    expect(problems({}, weekly(localDate(2028, 1, 8)))).toEqual([['repeat', E.repeatTooMany]])
    expect(problems({}, weekly(localDate(9999, 1, 8)))).toEqual([['repeat', E.repeatTooMany]])
  })

  it('lists them in the order the form shows them', () => {
    expect(hostFormProblems(form({ title: ' ', date: localDate(2020, 1, 1) }), { ...single, enabled: true, endDate: localDate(2019, 1, 1) }, check({ payMode: 'venmo' })).map(p => p.field))
      .toEqual(['title', 'location', 'date', 'price', 'repeat'])
  })
})

describe('Repeat keeps every game when the time changes later', () => {
  afterEach(() => setCityTimeZone(null))
  it.each(['America/Chicago', 'America/Los_Angeles', 'Europe/London'])('10 AM to 7 PM is still 5 games, at 7 PM in %s, across a clock change', zone => {
    setCityTimeZone(zone)
    const morning = localDate(2026, 10, 12, 10, 0)
    const until = new Date(morning); until.setDate(until.getDate() + 28)
    const evening = localDate(2026, 10, 12, 19, 0)
    const args = saveEventArgs({ editId: null, form: form({ date: evening }), recurrence: { ...single, enabled: true, endDate: until }, tagIds: [], clubId: null })
    expect(args.p_dates).toEqual([12, 19, 26, 33, 40].map(d => fromCityWall(localDate(2026, 10, d, 19, 0), zone).toISOString()))
  })
})

describe('eventColumns', () => {
  it('keeps Venmo only for a paid game, and empty text as null', () => {
    expect(eventColumns(form({ priceText: '5.5', venmoHandle: ' ana ' }), 'c1')).toMatchObject({ price: 5.5, venmo_handle: 'ana', club_id: 'c1', description: null, location: null })
    expect(eventColumns(form({ priceText: '', venmoHandle: 'ana' }), null)).toMatchObject({ price: null, venmo_handle: null })
    expect(eventColumns(form({ priceText: '0', venmoHandle: 'ana' }), null).venmo_handle).toBeNull()
  })

  it('writes an unlimited cap as null and the coordinates as given', () => {
    const cols = eventColumns(form({ maxAttendees: null, locationLatitude: 1, locationLongitude: 2 }), null)
    expect(cols).toMatchObject({ max_attendees: null, latitude: 1, longitude: 2 })
  })

})

describe('recentVenuesFrom / formWithTemplate', () => {
  it('keeps the first five distinct venues that are on the map, newest first', () => {
    const row = (location: string | null, latitude: number | null = 9) => ({ location, latitude, longitude: latitude })
    const rows = [row('Zilker', 1), row(null), row('Unplaced', null), row('Zilker', 2), row('A'), row('B'), row('C'), row('D'), row('E')]
    expect(recentVenuesFrom(rows).map(v => v.display)).toEqual(['Zilker', 'A', 'B', 'C', 'D'])
    expect(recentVenuesFrom(rows)[0].latitude).toBe(1)
  })

  it('a template or a booked court is placed by the venue list or the host\'s last game there, so it stays in its city (Dec 21 2026)', () => {
    const f = formWithTemplate(form({ locationLatitude: 1, locationLongitude: 2 }), { title: 'Sand', description: null, location: 'Butler Park', max_attendees: 8 })
    expect(placeToFind(f)).toBe('Butler Park')
    expect(withPlace(f, null)).toBe(f)
    const placed = withPlace(f, { latitude: 30.26, longitude: -97.75 })
    const cols = eventColumns(placed, null)
    expect(gameInFeedRegion(cols, 'austin')).toBe(true)
    expect(gameInFeedRegion(cols, 'houston')).toBe(false)
    // A listed venue needs no lookup; a place already on the map is left alone.
    const roots = form({ location: 'Roots' })
    expect(placeToFind(roots)).toBeNull()
    expect(withPlace(roots, null).locationLatitude).toBeCloseTo(30.45, 1)
    expect(withPlace(placed, { latitude: 0, longitude: 0 })).toBe(placed)
    expect(placeToFind(form())).toBeNull()
  })

  it('applies a template and clears coordinates it does not have', () => {
    const f = formWithTemplate(form({ locationLatitude: 1, locationLongitude: 2, priceText: '5' }), { title: 'Sand 4s', description: null, location: 'Zilker', max_attendees: 8 })
    expect(f).toMatchObject({ title: 'Sand 4s', description: '', location: 'Zilker', maxAttendees: 8, locationLatitude: null, priceText: '5' })
  })
})

describe('More options (Dec 2 2026: the form shows only what most games need)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { moreOptionsChanged, moreOptionsSummary, titleForSave } = require('../utils/hostForm') as typeof import('../utils/hostForm')
  const base = { skillNames: [], description: '', bringCount: 0, requiresApproval: false, repeatCount: 1, clubName: null, saveAsTemplate: false }

  it('summarises the defaults in one line', () => {
    expect(moreOptionsSummary(base)).toBe('Once · All levels · Anyone can join')
    expect(moreOptionsSummary({ ...base, repeatCount: null })).toBe('All levels · Anyone can join')
  })

  it('names what is set', () => {
    expect(moreOptionsSummary({ ...base, skillNames: ['BB', 'B'], requiresApproval: true, repeatCount: 6, clubName: 'Northside', bringCount: 2 }))
      .toBe('6 games · BB, B · You approve who joins · Northside · 2 to bring')
  })

  it('starts open only when something inside differs from a new game', () => {
    expect(moreOptionsChanged(base)).toBe(false)
    expect(moreOptionsChanged({ ...base, clubName: 'Northside' })).toBe(false)
    expect(moreOptionsChanged({ ...base, repeatCount: null })).toBe(false)
    for (const patch of [{ skillNames: ['A'] }, { description: 'Bring a friend' }, { bringCount: 1 }, { requiresApproval: true }, { repeatCount: 4 }, { saveAsTemplate: true }]) {
      expect(moreOptionsChanged({ ...base, ...patch })).toBe(true)
    }
    expect(moreOptionsChanged({ ...base, description: '   ' })).toBe(false)
  })

  it('a blank title saves as the name the form wrote', () => {
    expect(titleForSave('  ', 'Sand open play at Zilker')).toBe('Sand open play at Zilker')
    expect(titleForSave(' Tuesday 6s ', 'Sand open play at Zilker')).toBe('Tuesday 6s')
  })

  it('guard: only the basics sit outside More options', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src: string = require('fs').readFileSync(require('path').resolve(__dirname, '../app/(app)/host.tsx'), 'utf8')
    const outside = src.replace(/<MoreOptionsSection[\s\S]*?<\/MoreOptionsSection>/, '')
    const sections = [...outside.matchAll(/<(\w+Section)\b/g)].map(m => m[1])
    // A new field goes inside More options unless nearly every game needs it.
    // PollVotersSection shows only on a game made from a club poll (#673), where telling its voters is the point.
    expect(sections).toEqual(['TypeSection', 'WhereSection', 'WhenSection', 'PollVotersSection', 'SurfaceSection', 'PlayersSection', 'PriceSection', 'NameSection'])
    expect(src).toMatch(/<MoreOptionsSection/)
  })
})

it('guard: e2e finds the title field by testID (its placeholder changes with the game)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('fs') as typeof import('fs'), path = require('path') as typeof import('path')
  const dir = path.resolve(__dirname, '../e2e')
  const hits = (fs.readdirSync(dir, { recursive: true }) as string[]).filter(f => f.endsWith('.ts'))
    .filter(f => fs.readFileSync(path.join(dir, f), 'utf8').includes("getByPlaceholder('Friday Night Round Robin')"))
  expect(hits).toEqual([])
})

describe('one screen (Dec 22 2026): what a new game starts from', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { autoTitle, dayChoices, formAgain, formFromLast, onDay, sameSlotNext } = require('../utils/hostForm') as typeof import('../utils/hostForm')
  const key = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`
  // Tue, Dec 22 2026, 10:00 AM in Austin.
  const now = new Date('2026-12-22T16:00:00Z')

  it('writes the name from the surface and the place', () => {
    expect(autoTitle({ surface: 'sand', location: 'Butler Park, 1000 Barton Springs Rd, Austin' }, 'Open Play')).toBe('Sand open play at Butler Park')
    expect(autoTitle({ surface: null, location: 'Roots' }, null)).toBe('Open Play at Roots')
    expect(autoTitle({ surface: 'indoor', location: '' }, null)).toBe('Indoor open play')
    expect(autoTitle({ surface: null, location: 'x'.repeat(200) }, null)).toHaveLength(100)
  })

  it('the last game gives the next same weekday and hour, never one that has passed, across a clock change too', () => {
    expect(sameSlotNext('2026-12-15T22:00:00Z', now).getTime()).toBe(localDate(2026, 12, 22, 16).getTime())
    expect(sameSlotNext('2026-12-15T15:00:00Z', now).getTime()).toBe(localDate(2026, 12, 29, 9).getTime())
    // Posted in October (daylight time) at 7 PM: still 7 PM.
    expect(sameSlotNext('2026-10-20T00:00:00Z', now).getHours()).toBe(19)
  })

  it('never carries over a price or a place by itself', () => {
    const f = formFromLast(emptyForm(now), { id: 'e', title: 'T', event_date: '2026-12-15T22:00:00Z', duration_minutes: 90, max_attendees: null, venmo_handle: 'maya' }, now)
    expect(f).toMatchObject({ durationMinutes: 90, maxAttendees: null, venmoHandle: 'maya', priceText: '', location: '' })
  })

  it('Post again repeats everything on a free date, and a name the form wrote stays the form’s', () => {
    const old = { id: 'e', title: 'Sand open play at Zilker', description: 'Bring water', location: 'Zilker', latitude: 1, longitude: 2, event_date: '2026-12-01T01:00:00Z', duration_minutes: 120, max_attendees: 12, price: 10, venmo_handle: 'maya', requires_approval: true, surface: 'sand', club_id: null, event_tags: [] } as unknown as EventEditSource
    const f = formAgain(old, now)
    expect(f).toMatchObject({ title: '', location: 'Zilker', locationLatitude: 1, priceText: '10.00', maxAttendees: 12, requiresApproval: true, description: 'Bring water' })
    expect(f.date > localDate(2026, 12, 22, 10)).toBe(true)
    expect(formAgain({ ...old, title: 'Maya’s Mondays' }, now).title).toBe('Maya’s Mondays')
  })

  it('offers the next five days, and the picked one when it is another', () => {
    expect(dayChoices(localDate(2026, 12, 24, 19), now).map(key)).toEqual(['12/22', '12/23', '12/24', '12/25', '12/26'])
    expect(dayChoices(localDate(2027, 1, 12, 19), now).map(key)).toEqual(['12/22', '12/23', '12/24', '12/25', '1/12'])
    expect(dayChoices(localDate(2026, 12, 1, 19), now).map(key)).toEqual(['12/1', '12/22', '12/23', '12/24', '12/25'])
    expect(onDay(localDate(2027, 1, 2), localDate(2026, 12, 22, 19)).getTime()).toBe(localDate(2027, 1, 2, 19).getTime())
  })
})
