import { landsOnFeed, SPLASH_FEED_WAIT_MAX_MS, splashMayEnd } from '../utils/splash'
import { __resetFeedReady, isFeedReady, markFeedReady } from '../lib/firstScreen'

// Dec 4 2026 (Bryan): when the loading animation ends, the games should already be there.
// A launch that opens on Events keeps the splash until the feed has its first rows; if
// that takes too long the splash still goes and the feed shows its own loading state.
describe('splashMayEnd', () => {
  const base = { appReady: true, waitsForFeed: true, feedReady: false, elapsedMs: 500 }
  it('waits for the app itself first', () => {
    expect(splashMayEnd({ ...base, appReady: false, feedReady: true })).toBe(false)
  })
  it('on Events, waits for the feed', () => {
    expect(splashMayEnd(base)).toBe(false)
    expect(splashMayEnd({ ...base, feedReady: true })).toBe(true)
  })
  it('gives up waiting at the cap, so a stalled server never traps anyone on the splash', () => {
    expect(splashMayEnd({ ...base, elapsedMs: SPLASH_FEED_WAIT_MAX_MS - 1 })).toBe(false)
    expect(splashMayEnd({ ...base, elapsedMs: SPLASH_FEED_WAIT_MAX_MS })).toBe(true)
  })
  it('other screens do not wait for the feed', () => {
    expect(splashMayEnd({ ...base, waitsForFeed: false })).toBe(true)
  })
})

describe('landsOnFeed', () => {
  it.each([['/', true], ['', true], ['/event/abc', false], ['/clubs', false], ['/login', false]])('%s → %s', (path, want) => {
    expect(landsOnFeed(path)).toBe(want)
  })
})

describe('feed ready signal', () => {
  beforeEach(__resetFeedReady)
  it('is set once and stays set', () => {
    expect(isFeedReady()).toBe(false)
    markFeedReady()
    markFeedReady()
    expect(isFeedReady()).toBe(true)
  })
})
