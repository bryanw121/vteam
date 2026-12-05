import { venueColor } from '../utils/venueColor'
import { CLUB_TILE_COLORS } from '../constants/theme'

// Dec 4 2026 (Bryan): outside games are coloured by venue, so a feed of nothing but outside
// games still has colour. Same venue, same colour, everywhere.
describe('venueColor', () => {
  it('gives a venue the same colour every time, whatever its case or spacing', () => {
    expect(venueColor('Volleyworld Austin')).toBe(venueColor('volleyworld  austin '))
  })
  it('uses the venue first, the organizer when there is no venue', () => {
    expect(venueColor('Austin Sports Center', 'ACES')).toBe(venueColor('Austin Sports Center'))
    expect(venueColor(null, 'NAGVA')).toBe(venueColor('NAGVA'))
  })
  it('always picks from the palette', () => {
    for (const v of ['Volleyworld Austin', 'ATX Beach', 'Zilker Park', 'Mission Concepcion Sports Complex', '', 'x']) {
      expect(CLUB_TILE_COLORS).toContain(venueColor(v))
    }
  })
  it('spreads common venues over more than one colour', () => {
    const venues = ['Volleyworld Austin', 'ATX Beach Volleyball', 'Austin Sports Center', 'Zilker Park', 'Butler Park Sand Courts', 'Pease Park']
    expect(new Set(venues.map(v => venueColor(v))).size).toBeGreaterThan(2)
  })
})

// White text sits on every venue colour (time tiles, date blocks), so each must reach 4.5:1.
function luminance(hex: string): number {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
it.each(CLUB_TILE_COLORS.map(c => [c]))('white on %s reads at 4.5:1 or better', c => {
  expect((1 + 0.05) / (luminance(c) + 0.05)).toBeGreaterThanOrEqual(4.5)
})
