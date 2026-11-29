import { matchesProgramWhen, matchesWhen } from '../utils/feedWhen'
import { parseFeedFilters } from '../utils/feedFilters'
import { VIEW } from '../utils/urlViews'
import { DST_DAYS } from './helpers/clock'

describe('matchesWhen (#419)', () => {
  // Wed Nov 18 2026 in America/Chicago (CST = UTC-6):
  // 4:59 PM CT = 22:59 UTC; 5:00 PM CT = 23:00 UTC.
  it('splits weekdays at 5:00 PM America/Chicago', () => {
    expect(matchesWhen('2026-11-18T22:59:00Z', 'weekday_day')).toBe(true)
    expect(matchesWhen('2026-11-18T22:59:00Z', 'weekday_evening')).toBe(false)
    expect(matchesWhen('2026-11-18T23:00:00Z', 'weekday_evening')).toBe(true)
    expect(matchesWhen('2026-11-18T23:00:00Z', 'weekday_day')).toBe(false)
    expect(matchesWhen('2026-11-18T23:00:00Z', 'weekend')).toBe(false)
  })

  it('matches Saturday and Sunday as weekend', () => {
    // Sat Nov 21 2026 10:00 AM CT = 16:00 UTC; Sun Nov 22 2026 6:00 PM CT = Nov 23 00:00 UTC
    expect(matchesWhen('2026-11-21T16:00:00Z', 'weekend')).toBe(true)
    expect(matchesWhen('2026-11-21T16:00:00Z', 'weekday_day')).toBe(false)
    expect(matchesWhen('2026-11-23T00:00:00Z', 'weekend')).toBe(true)
    expect(matchesWhen('2026-11-23T00:00:00Z', 'weekday_evening')).toBe(false)
  })

  it('handles DST transition days in America/Chicago', () => {
    // DST_DAYS.springForward is Sun Mar 8 2026 (weekend); DST_DAYS.fallBack is Sun Nov 1 2026 (weekend)
    expect(matchesWhen(`${DST_DAYS.springForward}T18:00:00Z`, 'weekend')).toBe(true)
    expect(matchesWhen(`${DST_DAYS.fallBack}T18:00:00Z`, 'weekend')).toBe(true)
  })

  it('always matches any', () => {
    expect(matchesWhen('2026-11-18T22:59:00Z', 'any')).toBe(true)
  })
})

describe('matchesProgramWhen (#419)', () => {
  it('matches multi-day tournaments if any day fits', () => {
    // Fri Nov 20 – Sun Nov 22 2026
    expect(matchesProgramWhen('2026-11-20', '2026-11-22', 'weekend')).toBe(true)
    expect(matchesProgramWhen('2026-11-20', '2026-11-22', 'weekday_evening')).toBe(true)
    // Sat Nov 21 – Sun Nov 22 2026
    expect(matchesProgramWhen('2026-11-21', '2026-11-22', 'weekend')).toBe(true)
    expect(matchesProgramWhen('2026-11-21', '2026-11-22', 'weekday_day')).toBe(false)
  })
})

describe('feedFilters & VIEW.feed.when (#419)', () => {
  it('persists valid when values and falls back on unknown or missing values', () => {
    expect(parseFeedFilters(JSON.stringify({ filter: 'open_play', surface: 'sand', when: 'weekend' }))).toEqual({
      filter: 'open_play',
      surface: 'sand',
      when: 'weekend',
    })
    expect(parseFeedFilters(JSON.stringify({ filter: 'all', surface: 'any', when: 'bogus' })).when).toBe('any')
    expect(parseFeedFilters(JSON.stringify({ filter: 'all', surface: 'any' })).when).toBe('any')
  })

  it('omits default any from URL and parses valid values', () => {
    expect(VIEW.feed.when.format('any')).toBeUndefined()
    expect(VIEW.feed.when.format('weekday_evening')).toBe('weekday_evening')
    expect(VIEW.feed.when.parse('weekend')).toBe('weekend')
    expect(VIEW.feed.when.parse('invalid')).toBe('any')
  })
})
