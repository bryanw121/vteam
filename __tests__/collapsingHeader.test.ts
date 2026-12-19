import { theme } from '../constants/theme'
import { FEED_CARD_ELEVATIONS, headerAway, headerHeightChanged, headerSlide, headerElevation, clampOrigin, collapsedBarOpacity, feedScrollY, hiddenAfterResize, nextHidden, scrollDirection, snapTarget } from '../utils/collapsingHeader'

const H = 220

describe('nextHidden', () => {
  it('follows the scroll and stops at fully shown and fully hidden', () => {
    expect(nextHidden(0, 30, H)).toBe(30)
    expect(nextHidden(200, 50, H)).toBe(H)
    expect(nextHidden(30, -50, H)).toBe(0)
  })

  it('scrolling up anywhere in the feed starts bringing it back', () => {
    // Deep in the feed with the header gone, a 20-point flick up shows 20 points of it.
    expect(nextHidden(H, -20, H)).toBe(H - 20)
  })

  it('does nothing before the header is measured', () => {
    expect(nextHidden(0, 100, 0)).toBe(0)
  })
})

describe('snapTarget', () => {
  it('leaves a header that is fully shown or fully hidden', () => {
    expect(snapTarget(0, H, 900)).toBeNull()
    expect(snapTarget(H, H, 900)).toBeNull()
  })

  it('finishes the move the scroll was closer to', () => {
    expect(snapTarget(150, H, 900)).toBe(H)
    expect(snapTarget(60, H, 900)).toBe(0)
  })

  it('finishes the move the finger was making, however little of a tall header it moved', () => {
    // A tall header (first-visit banner): a flick up showed 140 of 380 points. It comes back.
    expect(snapTarget(240, 380, 2000, -1)).toBe(0)
    // A short scroll down hides it, even with most of it still showing.
    expect(snapTarget(60, 380, 2000, 1)).toBe(380)
  })

  it('always comes back near the top, so no blank band opens above the first game', () => {
    expect(snapTarget(150, H, 150)).toBe(0)
  })
})

describe('scrollDirection', () => {
  it('is the sign of the last step, and keeps it while the scroll stands still', () => {
    expect(scrollDirection(0, -4)).toBe(-1)
    expect(scrollDirection(-1, 7)).toBe(1)
    expect(scrollDirection(-1, 0)).toBe(-1)
  })
})

describe('feedScrollY', () => {
  it('treats the iOS pull past the top as the top', () => {
    expect(feedScrollY(-80)).toBe(0)
    expect(feedScrollY(42)).toBe(42)
  })
})

describe('collapsedBarOpacity', () => {
  it('is hidden while most of the header shows, then fades in over the last 40 points', () => {
    expect(collapsedBarOpacity(0, H)).toBe(0)
    expect(collapsedBarOpacity(H - 40, H)).toBe(0)
    expect(collapsedBarOpacity(H - 20, H)).toBeCloseTo(0.5)
    expect(collapsedBarOpacity(H, H)).toBe(1)
  })
})

describe('headerElevation', () => {
  it('lifts the header above every card shadow, so cards never slide over it on Android', () => {
    const h = headerElevation(FEED_CARD_ELEVATIONS)
    for (const key of ['sm', 'md', 'card'] as const) expect(h).toBeGreaterThan(theme.shadow[key].elevation)
  })
})

describe('headerAway', () => {
  it('is true only once the header is fully hidden, so screen readers skip it then and only then', () => {
    expect(headerAway(H, H)).toBe(true)
    expect(headerAway(H - 1, H)).toBe(false)
    expect(headerAway(0, 0)).toBe(false)
  })
})

// A header of 211.4 points rounded to 211 left a sliver of the day strip on screen when "gone"
// (the Android flow 05-collapsing-header, red from Dec 9 2026).
describe('a header whose height is not a whole number', () => {
  it('slides at least its whole height, whatever the fraction', () => {
    for (const drawn of [211, 211.05, 211.4, 211.5, 211.99]) {
      expect(nextHidden(0, 900, headerSlide(drawn))).toBeGreaterThanOrEqual(drawn)
    }
  })

  it('measures again when it grows at all, and ignores a point less', () => {
    expect(headerHeightChanged(0, 212)).toBe(true)
    expect(headerHeightChanged(212, 213)).toBe(true)
    expect(headerHeightChanged(212, 211)).toBe(false)
    expect(headerHeightChanged(212, 180)).toBe(true)
    expect(headerHeightChanged(212, 0)).toBe(false)
  })
})

describe('a header that changes height mid-feed', () => {
  it('stays away if it was away, and as it was if it was showing', () => {
    expect(hiddenAfterResize(H, H, H + 60)).toBe(H + 60)
    expect(hiddenAfterResize(H, H, H - 60)).toBe(H - 60)
    expect(hiddenAfterResize(0, H, H + 60)).toBe(0)
    expect(hiddenAfterResize(0, 0, H)).toBe(0)
  })

  it('starts the new clamp where the header is, however far down the feed', () => {
    expect(1500 + -220 - clampOrigin(1500, -220, 0)).toBe(0)
    expect(1500 + -220 - clampOrigin(1500, -220, H)).toBe(H)
  })
})
