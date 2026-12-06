import { clubShares, clubStyleOf, contrastWithWhite, isReadable } from '../utils/clubStyle'
import { STANDARD_CLUB_COLORS, darkenToReadable, paletteFromPixels, swapColors } from '../utils/clubPalette'

/** A picture as RGBA pixels: `parts` is [r, g, b, a, count]. */
function picture(...parts: [number, number, number, number, number][]): number[] {
  const out: number[] = []
  for (const [r, g, b, a, n] of parts) for (let i = 0; i < n; i++) out.push(r, g, b, a)
  return out
}

describe('club colors (Dec 5 2026)', () => {
  it('uses the same readability line as the database (white text at 4.5:1)', () => {
    expect(isReadable('#767676')).toBe(true)
    expect(isReadable('#777777')).toBe(false)
    expect(isReadable('#FFFFFF')).toBe(false)
    expect(isReadable('#F2C14E')).toBe(false)
    expect(isReadable('nope')).toBe(false)
  })

  it('every standard color is readable', () => {
    for (const c of STANDARD_CLUB_COLORS) expect(contrastWithWhite(c)).toBeGreaterThanOrEqual(4.5)
  })

  it('darkens a light color just enough, keeping its hue', () => {
    const gold = darkenToReadable('#F2C14E')
    expect(isReadable(gold)).toBe(true)
    expect(contrastWithWhite(gold)).toBeLessThan(5.5)
    expect(darkenToReadable('#0B6E8A')).toBe('#0B6E8A')
  })

  it('pulls the main colors from a logo, most common first, all readable, skipping the white background', () => {
    const logo = picture([255, 255, 255, 255, 500], [11, 110, 138, 255, 300], [242, 193, 78, 255, 150], [228, 87, 46, 255, 50])
    const colors = paletteFromPixels(logo)
    expect(colors.length).toBe(3)
    expect(colors[0]).toBe('#0B6E8A')
    for (const c of colors) expect(isReadable(c)).toBe(true)
  })

  it('finds nothing in a gray or see-through picture (the standard set is offered instead)', () => {
    expect(paletteFromPixels(picture([128, 128, 128, 255, 400], [250, 250, 250, 255, 400]))).toEqual([])
    expect(paletteFromPixels(picture([11, 110, 138, 0, 400]))).toEqual([])
    expect(paletteFromPixels([])).toEqual([])
  })

  it('merges near-identical shades into one color', () => {
    const colors = paletteFromPixels(picture([11, 110, 138, 255, 300], [14, 114, 142, 255, 300], [20, 120, 150, 255, 300]))
    expect(colors).toHaveLength(1)
  })

  it('a saved style is used only when it is readable; bad rows show nothing new', () => {
    expect(clubStyleOf({ colors: ['#0B6E8A', '#FFFFFF'], color_layout: 'diagonal' })).toEqual({ colors: ['#0B6E8A'], layout: 'diagonal' })
    expect(clubStyleOf({ colors: ['#FFFFFF'] })).toBeNull()
    expect(clubStyleOf({ colors: null })).toBeNull()
    expect(clubStyleOf({ colors: ['#0B6E8A'], color_layout: 'zigzag' })?.layout).toBe('solid')
    expect(clubStyleOf(null)).toBeNull()
  })

  it('gives the first color, where text sits, the most room in every layout', () => {
    expect(clubShares(1, 'diagonal')).toEqual([1])
    expect(clubShares(2, 'solid')).toEqual([1])
    expect(clubShares(2, 'diagonal')).toEqual([0.62, 0.38])
    expect(clubShares(3, 'bands')).toEqual([0.7, 0.15, 0.15])
    for (const layout of ['diagonal', 'stripes', 'bands'] as const) {
      for (const n of [2, 3]) {
        const shares = clubShares(n, layout)
        expect(shares).toHaveLength(n)
        expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1)
        expect(shares[0]).toBe(Math.max(...shares))
      }
    }
  })

  it('swaps two colors; anything else leaves the order alone', () => {
    expect(swapColors(['a', 'b', 'c'], 0, 2)).toEqual(['c', 'b', 'a'])
    expect(swapColors(['a', 'b'], 0, 5)).toEqual(['a', 'b'])
    expect(swapColors(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
  })
})
