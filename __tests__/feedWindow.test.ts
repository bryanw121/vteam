import { daySheetMonths, type DaySheetCell, feedWindowEnd, feedWindowLastMonth, inFeedWindow, stripDayCount } from '../utils/feedWindow'
import { FEED_WINDOW_DAYS } from '../constants/events'

describe('the Events feed window (a month out)', () => {
  it('ends 30 days after today, across a year', () => {
    expect(FEED_WINDOW_DAYS).toBe(31)
    expect(feedWindowEnd('2026-12-04')).toBe('2027-01-03')
    expect(feedWindowEnd('2027-02-10')).toBe('2027-03-12')
  })
  it('holds today through the last day, nothing before or after', () => {
    expect(inFeedWindow('2026-12-04', '2026-12-04')).toBe(true)
    expect(inFeedWindow('2027-01-03', '2026-12-04')).toBe(true)
    expect(inFeedWindow('2027-01-04', '2026-12-04')).toBe(false)
    expect(inFeedWindow('2026-12-03', '2026-12-04')).toBe(false)
  })
  it('stops loading after the month of the last day', () => {
    expect(feedWindowLastMonth('2026-12-04')).toBe('2027-01')
    expect(feedWindowLastMonth('2026-12-01')).toBe('2026-12')
  })
  it('the strip shows the window and two days past it', () => {
    expect(stripDayCount()).toBe(33)
  })
})

describe('daySheetMonths (standard calendar, #573)', () => {
  const months = daySheetMonths('2026-12-04')
  const cells = months.flatMap(m => m.weeks.flat()).filter(Boolean) as DaySheetCell[]
  const at = (d: string) => cells.find(c => c.date === d)!
  it('one block per month, today through the month the window ends', () => {
    expect(months.map(m => m.title)).toEqual(['December 2026', 'January 2027'])
  })
  it('each month starts on its weekday, with blanks before the 1st and after the last day', () => {
    expect(months[0].weeks[0].slice(0, 2)).toEqual([null, null]) // Dec 1 2026 is a Tuesday
    expect(months[0].weeks[0][2]?.date).toBe('2026-12-01')
    expect(months.every(m => m.weeks.every(w => w.length === 7))).toBe(true)
    expect(months[1].weeks.flat().filter(Boolean)).toHaveLength(31)
  })
  it('marks past days, window days and days past the window', () => {
    expect(at('2026-12-03')).toMatchObject({ past: true, inWindow: false })
    expect(at('2026-12-04')).toMatchObject({ past: false, inWindow: true, bandStart: true })
    expect(at('2027-01-03')).toMatchObject({ inWindow: true, bandEnd: true })
    expect(at('2027-01-04')).toMatchObject({ past: false, inWindow: false })
  })
  it('every month of two years lays out right', () => {
    for (let i = 0; i < 24; i++) {
      const d = new Date(2026, i, 15)
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-15`
      const [first] = daySheetMonths(today)
      const firstCell = first.weeks.flat().find(Boolean)!
      expect(firstCell.date.endsWith('-01')).toBe(true)
      expect(first.weeks[0].indexOf(firstCell)).toBe(new Date(d.getFullYear(), d.getMonth(), 1).getDay())
      expect(first.weeks.flat().filter(Boolean)).toHaveLength(new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())
    }
  })
})
