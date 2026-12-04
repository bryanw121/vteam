import { daySheetWeeks, feedWindowEnd, feedWindowLastMonth, inFeedWindow, stripDayCount } from '../utils/feedWindow'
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

describe('daySheetWeeks', () => {
  const weeks = daySheetWeeks('2026-12-04')
  const cells = weeks.flat()
  it('runs Sunday to Saturday, from this week to the week after the window ends', () => {
    expect(cells[0].date).toBe('2026-11-29')
    expect(cells[cells.length - 1].date).toBe('2027-01-16')
    expect(weeks.every(w => w.length === 7)).toBe(true)
  })
  it('marks past days, window days and days past the window', () => {
    const at = (d: string) => cells.find(c => c.date === d)!
    expect(at('2026-12-03')).toMatchObject({ past: true, inWindow: false })
    expect(at('2026-12-04')).toMatchObject({ past: false, inWindow: true, bandStart: true })
    expect(at('2027-01-03')).toMatchObject({ inWindow: true, bandEnd: true })
    expect(at('2027-01-04')).toMatchObject({ past: false, inWindow: false })
  })
  it('names the month on its first day', () => {
    expect(cells.find(c => c.date === '2027-01-01')!.month).toBe('Jan')
    expect(cells.find(c => c.date === '2026-12-05')!.month).toBe('')
  })
  it('rounds the band at row ends', () => {
    const sat = cells.find(c => c.date === '2026-12-12')!
    const sun = cells.find(c => c.date === '2026-12-13')!
    expect(sat.bandEnd).toBe(true)
    expect(sun.bandStart).toBe(true)
  })
})
