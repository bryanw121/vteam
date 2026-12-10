import React from 'react'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'
import { render } from '@testing-library/react-native'
import { EventCard, RowEventCard } from '../components/EventCard'
import { cardEnded, endedLine } from '../utils/eventCardModel'
import { dayLabel, groupByDay } from '../utils'
import { cityWall, travelTo } from './helpers/clock'
import type { EventWithDetails } from '../types'

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/',
}))
jest.mock('expo-image', () => ({ Image: () => null }))

// Every game card says its day (#659): on phones the card shows only a time, because the Events
// feed puts the day in a header above it. Search, Games I played, Games I host and club pages used
// the same card with no header, so two "Sand Doubles · 4:00 PM" cards a week apart looked alike.

const ROOT = resolve(__dirname, '..')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx$/.test(name) ? [path] : []
  })
}

/** Source without comments, so a file that only mentions the prop in a comment doesn't count. */
function code(file: string): string {
  return readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

function event(over: Partial<EventWithDetails> = {}): EventWithDetails {
  return {
    id: 'e1', created_by: 'host', club_id: null, title: 'Sand Doubles', description: null, location: 'Butler Park',
    event_date: cityWall(2030, 1, 19, 16, 0).toISOString(), duration_minutes: 120, max_attendees: 12, created_at: 'x', price: 0,
    requires_approval: false, cancelled_at: null, profiles: null, event_tags: [], clubs: null,
    event_attendees_attending: [{ count: 9 }], event_guests_attending: [{ count: 0 }],
    ...over,
  } as unknown as EventWithDetails
}

afterEach(() => jest.useRealTimers())

describe('the pattern: a card that hides its day sits under a DayHeader', () => {
  it('every file passing underDayHeader also draws a DayHeader', () => {
    const offenders = ['app', 'components']
      .flatMap(dir => sources(join(ROOT, dir)))
      .filter(file => /\bunderDayHeader\b(?!\?)/.test(code(file)))
      .filter(file => !file.endsWith('components/EventCard.tsx'))
      .filter(file => !/<DayHeader\b/.test(code(file)))
      .map(file => file.slice(ROOT.length + 1))
    expect(offenders).toEqual([])
  })

  it('the lists that show game cards group them under day headers', () => {
    for (const file of [
      'app/(app)/search.tsx',
      'app/(app)/(tabs)/settings/history.tsx',
      'app/(app)/(tabs)/settings/hosted.tsx',
      'components/club/ClubMembersList.tsx',
      'components/events/EventsFeedMobile.tsx',
    ]) expect([file, /<DayHeader\b/.test(readFileSync(join(ROOT, file), 'utf8'))]).toEqual([file, true])
  })
})

describe('EventCard says its day', () => {
  it('puts the day in the time pill unless a header above says it', () => {
    travelTo(cityWall(2030, 1, 10, 9, 0))
    const alone = render(<EventCard event={event()} />)
    expect(alone.queryByText('Sat, Jan 19 · 4:00 PM')).not.toBeNull()
    const under = render(<EventCard event={event()} underDayHeader />)
    expect(under.queryByText('4:00 PM')).not.toBeNull()
    expect(under.queryByText(/Jan 19/)).toBeNull()
  })
})

describe.each([['EventCard', EventCard], ['RowEventCard', RowEventCard]])('%s after the game', (_n, Card) => {
  it('says who went and offers no Join', () => {
    travelTo(cityWall(2030, 1, 25, 9, 0))
    const view = render(<Card event={event({ my_attendance: [{ user_id: 'me', status: 'attending' }] } as Partial<EventWithDetails>)} currentUserId="me" onRsvp={jest.fn(async () => {})} />)
    expect(view.queryByText('You played · 9 went')).not.toBeNull()
    expect(view.queryByText('Join')).toBeNull()
    expect(view.queryByText(/spots? left/)).toBeNull()
  })
})

describe('day rules', () => {
  it('labels days around today, and other years in full', () => {
    expect(dayLabel('2026-12-08', '2026-12-09')).toBe('Yesterday')
    expect(dayLabel('2026-12-12', '2026-12-09')).toBe('Sat, Dec 12')
    expect(dayLabel('2025-11-14', '2026-12-09')).toBe('Fri, Nov 14, 2025')
  })

  it("groups by the city's day in the order given", () => {
    const a = event({ id: 'a', event_date: cityWall(2030, 1, 19, 23, 30).toISOString() })
    const b = event({ id: 'b', event_date: cityWall(2030, 1, 19, 8, 0).toISOString() })
    const c = event({ id: 'c', event_date: cityWall(2030, 1, 20, 0, 30).toISOString() })
    expect(groupByDay([c, a, b]).map(d => [d.date, d.items.map(e => e.id)])).toEqual([
      ['2030-01-20', ['c']],
      ['2030-01-19', ['a', 'b']],
    ])
  })

  it('ends a game two hours after the start when it has no length', () => {
    const start = cityWall(2030, 1, 19, 16, 0).getTime()
    expect(cardEnded({ event_date: new Date(start).toISOString(), duration_minutes: null }, start + 119 * 60_000)).toBe(false)
    expect(cardEnded({ event_date: new Date(start).toISOString(), duration_minutes: null }, start + 121 * 60_000)).toBe(true)
  })

  it('names the host first, then the player', () => {
    expect(endedLine({ attendeeCount: 12, isAttending: true }, true)).toBe('You hosted · 12 went')
    expect(endedLine({ attendeeCount: 12, isAttending: true }, false)).toBe('You played · 12 went')
    expect(endedLine({ attendeeCount: 1, isAttending: false }, false)).toBe('1 went')
  })
})
