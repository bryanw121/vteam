import { daysInRange, feedDayRange, feedDayValue, nextRangePick } from '../utils/urlState'

const today = '2026-12-07'

describe('picking days like Google Flights (Dec 7 2026)', () => {
  it('reads one day or a range from the link', () => {
    expect(feedDayRange('2026-12-10', today)).toEqual({ from: '2026-12-10', to: null })
    expect(feedDayRange('2026-12-10..2026-12-13', today)).toEqual({ from: '2026-12-10', to: '2026-12-13' })
    expect(feedDayRange('2026-12-13..2026-12-10', today)).toEqual({ from: '2026-12-10', to: '2026-12-13' })
  })

  it('clips a range to today and drops what can\'t be shown', () => {
    expect(feedDayRange('2026-12-01..2026-12-09', today)).toEqual({ from: today, to: '2026-12-09' })
    expect(feedDayRange('2026-12-01..2026-12-05', today)).toBeNull()
    expect(feedDayRange('2026-12-10..2026-12-10', today)).toEqual({ from: '2026-12-10', to: null })
    expect(feedDayRange('2026-12-10..2027-12-10', today)).toBeNull()
    expect(feedDayRange('2026-12-10..x', today)).toBeNull()
    expect(feedDayRange('a..b..c', today)).toBeNull()
    expect(feedDayRange(undefined, today)).toBeNull()
  })

  it('writes the link back the same way (today alone is no link)', () => {
    expect(feedDayValue('2026-12-10', '2026-12-13', today)).toBe('2026-12-10..2026-12-13')
    expect(feedDayValue('2026-12-10', null, today)).toBe('2026-12-10')
    expect(feedDayValue(today, null, today)).toBe('')
    for (const v of ['2026-12-10..2026-12-13', '2026-12-10']) {
      const r = feedDayRange(v, today)!
      expect(feedDayValue(r.from, r.to, today)).toBe(v)
    }
  })

  it('taps: start, end, swap, and start over', () => {
    let p = nextRangePick({ from: null, to: null }, '2026-12-10')
    expect(p).toEqual({ from: '2026-12-10', to: null })
    p = nextRangePick(p, '2026-12-13')
    expect(p).toEqual({ from: '2026-12-10', to: '2026-12-13' })
    expect(nextRangePick(p, '2026-12-20')).toEqual({ from: '2026-12-20', to: null })
    expect(nextRangePick({ from: '2026-12-10', to: null }, '2026-12-08')).toEqual({ from: '2026-12-08', to: '2026-12-10' })
    expect(nextRangePick({ from: '2026-12-10', to: null }, '2026-12-10')).toEqual({ from: '2026-12-10', to: null })
  })

  it('lists the days of a range across a month end', () => {
    expect(daysInRange('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  })
})
