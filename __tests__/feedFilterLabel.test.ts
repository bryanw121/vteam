import { feedFilterButtonLabel } from '../utils/feedFilterLabel'
import { upcomingStripDays } from '../utils/calendarWeeks'
import { localDateKey } from '../utils'

describe('feedFilterButtonLabel (#423)', () => {
  it('shows plain Filter when nothing is active', () => {
    expect(feedFilterButtonLabel('all', 'any')).toEqual({ label: 'Filter', active: false })
  })

  it('shows type or surface alone when one is active', () => {
    expect(feedFilterButtonLabel('open_play', 'any')).toEqual({ label: 'Open play', active: true })
    expect(feedFilterButtonLabel('all', 'sand')).toEqual({ label: 'Sand', active: true })
  })

  it('joins type and surface with a middot when both are active', () => {
    expect(feedFilterButtonLabel('tournament', 'sand')).toEqual({ label: 'Tournament · Sand', active: true })
  })
})

describe('upcomingStripDays (#423)', () => {
  it('returns 14 consecutive local days starting from today', () => {
    const days = upcomingStripDays('2026-11-27')
    expect(days).toHaveLength(14)
    expect(localDateKey(days[0])).toBe('2026-11-27')
    expect(localDateKey(days[4])).toBe('2026-12-01')
    expect(localDateKey(days[13])).toBe('2026-12-10')
  })
})

describe('Filter sheet type chips (#542)', () => {
  const { FEED_TYPE_CHIPS } = require('../utils/feedFilterLabel')
  it('are sentence case, like every chip and button', () => {
    for (const c of FEED_TYPE_CHIPS) expect(c.label).toMatch(/^[A-Z][^A-Z]*$/)
  })
})
