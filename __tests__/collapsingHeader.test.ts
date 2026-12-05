import { collapsedBarOpacity, feedScrollY, nextHidden, snapTarget } from '../utils/collapsingHeader'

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

  it('always comes back near the top, so no blank band opens above the first game', () => {
    expect(snapTarget(150, H, 150)).toBe(0)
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
