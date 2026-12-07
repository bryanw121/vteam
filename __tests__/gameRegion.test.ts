import { gameInFeedRegion } from '../utils/feedRegion'

const AUSTIN_VENUE = { latitude: 30.39, longitude: -97.72 }   // north Austin
const DALLAS_VENUE = { latitude: 32.9, longitude: -96.75 }
const FAR = { latitude: 40.71, longitude: -74.0 }             // New York

describe('gameInFeedRegion (vteam games show in their own city, Dec 5 2026)', () => {
  it('places a game in the covered city nearest its venue', () => {
    expect(gameInFeedRegion(AUSTIN_VENUE, 'austin')).toBe(true)
    expect(gameInFeedRegion(AUSTIN_VENUE, 'dallas')).toBe(false)
    expect(gameInFeedRegion(DALLAS_VENUE, 'dallas')).toBe(true)
    expect(gameInFeedRegion(DALLAS_VENUE, 'austin')).toBe(false)
  })
  it('a game far from every city shows in none', () => {
    expect(gameInFeedRegion(FAR, 'austin')).toBe(false)
  })
  it('a game without coordinates (a typed address) shows everywhere', () => {
    expect(gameInFeedRegion({ latitude: null, longitude: null }, 'dallas')).toBe(true)
    expect(gameInFeedRegion({}, 'houston')).toBe(true)
  })
})
