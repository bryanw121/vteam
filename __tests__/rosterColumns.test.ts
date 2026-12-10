import { rosterTwoColumns } from '../utils/rosterColumns'

describe('rosterTwoColumns (#605)', () => {
  it('keeps two columns on a typical phone at the default size', () => {
    expect(rosterTwoColumns(true, 390, 1)).toBe(true)
  })
  it('uses one column on a 320-px phone', () => {
    expect(rosterTwoColumns(true, 320, 1)).toBe(false)
  })
  it('uses one column when the text is large enough to squeeze the names', () => {
    expect(rosterTwoColumns(true, 390, 1.3)).toBe(false)
    expect(rosterTwoColumns(true, 430, 1.15)).toBe(true)
  })
  it('never splits outside narrow web', () => {
    expect(rosterTwoColumns(false, 1280, 1)).toBe(false)
  })
})
