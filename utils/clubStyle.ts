/**
 * Club colors (Dec 5 2026): up to three colors, in order, and a layout. What cards need to draw
 * them; picking colors (from a picture, darkening) is in utils/clubPalette, which only the editor
 * loads. The database holds the same readability rule
 * (`club_color_readable`): white text at 4.5:1 or better on every color.
 */

export type ClubLayout = 'solid' | 'diagonal' | 'stripes' | 'bands'
export const CLUB_LAYOUTS: readonly ClubLayout[] = ['solid', 'diagonal', 'stripes', 'bands']
export const MAX_CLUB_COLORS = 3

const HEX = /^#[0-9a-f]{6}$/i

export function isHex(value: unknown): value is string {
  return typeof value === 'string' && HEX.test(value)
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function channel(v: number): number {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** Contrast of white text on this color (WCAG). */
export function contrastWithWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05)
}

export function isReadable(hex: string): boolean {
  return isHex(hex) && contrastWithWhite(hex) >= 4.5
}

/** A club's saved style, or null when its owner hasn't picked one (old rows, bad data). */
export function clubStyleOf(club: { colors?: string[] | null; color_layout?: string | null } | null | undefined): { colors: string[]; layout: ClubLayout } | null {
  const colors = (club?.colors ?? []).filter(isReadable).slice(0, MAX_CLUB_COLORS)
  if (colors.length === 0) return null
  const layout = CLUB_LAYOUTS.includes(club?.color_layout as ClubLayout) ? (club?.color_layout as ClubLayout) : 'solid'
  return { colors, layout }
}

/** How much of the box each color gets, in order (sums to 1): the first color, where text sits, gets the most. */
export function clubShares(count: number, layout: ClubLayout): number[] {
  if (layout === 'solid' || count <= 1) return [1]
  if (layout === 'bands') return count === 2 ? [0.8, 0.2] : [0.7, 0.15, 0.15]
  if (layout === 'diagonal') return count === 2 ? [0.62, 0.38] : [0.6, 0.22, 0.18]
  return Array.from({ length: count }, () => 1 / count)
}
