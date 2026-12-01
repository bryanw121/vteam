import { parseStoredPick, parseStoredRegion } from '../utils/feedRegion'

describe('the saved city remembers how it was picked (Nov 30 2026)', () => {
  it('keeps a location pick as one to follow', () => {
    expect(parseStoredPick(JSON.stringify({ region: 'austin', how: 'device' }))).toEqual({ region: 'austin', how: 'device' })
  })
  it('treats older saves and list picks as fixed', () => {
    expect(parseStoredPick(JSON.stringify({ region: 'dallas' }))).toEqual({ region: 'dallas', how: 'list' })
    expect(parseStoredPick(JSON.stringify({ region: 'dallas', how: 'list' }))).toEqual({ region: 'dallas', how: 'list' })
    expect(parseStoredRegion(JSON.stringify({ region: 'dallas', how: 'device' }))).toBe('dallas')
  })
  it('ignores anything else', () => {
    expect(parseStoredPick('nope')).toBeNull()
    expect(parseStoredPick(JSON.stringify({ region: 'nowhere' }))).toBeNull()
    expect(parseStoredPick(null)).toBeNull()
  })
})
