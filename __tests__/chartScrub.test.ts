import { keyStep, momentLabel, nearestIndex, readout } from '../utils/chartScrub'

describe('reading a graph by dragging (#604)', () => {
  it('snaps a finger to the nearest point, ends included, past the edges too', () => {
    expect(nearestIndex(40, 40, 300, 4)).toBe(0)
    expect(nearestIndex(340, 40, 300, 4)).toBe(3)
    expect(nearestIndex(150, 40, 300, 4)).toBe(1)
    expect(nearestIndex(-50, 40, 300, 4)).toBe(0)
    expect(nearestIndex(900, 40, 300, 4)).toBe(3)
  })

  it('bars: slots, not ends', () => {
    expect(nearestIndex(40 + 74, 40, 300, 4, 'bar')).toBe(0)
    expect(nearestIndex(40 + 76, 40, 300, 4, 'bar')).toBe(1)
    expect(nearestIndex(339, 40, 300, 4, 'bar')).toBe(3)
  })

  it('one point, no points, no width', () => {
    expect(nearestIndex(10, 0, 300, 1)).toBe(0)
    expect(nearestIndex(10, 0, 300, 0)).toBeNull()
    expect(nearestIndex(10, 0, 0, 5)).toBeNull()
  })

  it('reads the picked point, else the latest; a gap is "No data"', () => {
    const labels = ['Mon', 'Tue', 'Wed']
    expect(readout([1, 2, 1234], labels, null)).toEqual({ value: '1,234', when: 'Wed', latest: true })
    expect(readout([1, null, 3], labels, 1)).toEqual({ value: 'No data', when: 'Tue', latest: false })
    expect(readout([], [], 0)).toBeNull()
  })

  it('says the weekday, in the club time zone', () => {
    // 1 PM UTC on Sun Dec 6 2026 is 7 AM in Austin.
    expect(momentLabel('2026-12-06T13:00:00Z')).toBe('Sun, Dec 6 · 7 AM')
    expect(momentLabel('2026-12-06T13:30:00Z')).toBe('Sun, Dec 6 · 7:30 AM')
  })

  it('keys: arrows move one point, Escape goes back to the latest', () => {
    expect(keyStep(null, 5, 'ArrowLeft')).toBe(3)
    expect(keyStep(0, 5, 'ArrowLeft')).toBe(0)
    expect(keyStep(4, 5, 'ArrowRight')).toBe(4)
    expect(keyStep(2, 5, 'Escape')).toBeNull()
    expect(keyStep(2, 5, 'a')).toBeUndefined()
  })
})
