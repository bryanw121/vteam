/**
 * Every Button variant draws the same height (#798, Dec 27 2026): the secondary's 1 pt outline was
 * added on top of the same padding as primary and danger, so Cancel drew 52 pt beside Delete's 50
 * in every ConfirmDialog, and Stay in / Not now beside Leave game / Join on the sheets. The outline
 * now sits inside the padding. Any variant or size whose padding plus border adds up differently
 * fails here; `button-pair-height` in the UI consistency check catches it on screen.
 */
import { StyleSheet } from 'react-native'
import { shared } from '../constants'

type Box = { paddingVertical?: number; paddingTop?: number; paddingBottom?: number; borderWidth?: number; borderTopWidth?: number; borderBottomWidth?: number; minHeight?: number }

/** Vertical space a style adds around the label: padding plus border, top and bottom. */
function chrome(...styles: object[]): number {
  const s = StyleSheet.flatten(styles) as Box
  const pad = (s.paddingTop ?? s.paddingVertical ?? 0) + (s.paddingBottom ?? s.paddingVertical ?? 0)
  const border = (s.borderTopWidth ?? s.borderWidth ?? 0) + (s.borderBottomWidth ?? s.borderWidth ?? 0)
  return pad + border
}

const VARIANTS = { primary: shared.buttonPrimary, secondary: shared.buttonSecondary, danger: shared.buttonDanger, ghost: shared.buttonGhost }

/** A one-line label's line box as the browser draws it: 14 pt Outfit (md) 18, 13 pt (sm, touch) 17. */
const LINE = { md: 18, sm: 17, touch: 17 }
const SIZES = { md: [], sm: [shared.buttonSm], touch: [shared.buttonTouch] } as Record<keyof typeof LINE, object[]>

/** How tall the variant draws: its minimum height, or the label plus padding and border if that is more. */
function drawnHeight(size: keyof typeof LINE, style: object): number {
  const flat = StyleSheet.flatten([shared.buttonBase, style, ...SIZES[size]]) as Box
  return Math.max(flat.minHeight ?? 0, LINE[size] + chrome(shared.buttonBase, style, ...SIZES[size]))
}

describe('Button variants share one height', () => {
  for (const size of Object.keys(SIZES) as (keyof typeof LINE)[]) {
    it(`at ${size}, every variant draws the same height`, () => {
      const byVariant = Object.fromEntries(Object.entries(VARIANTS).map(([v, style]) => [v, drawnHeight(size, style)]))
      expect(new Set(Object.values(byVariant)).size === 1 ? 'same' : byVariant).toBe('same')
    })
  }

  it('md draws 50 pt, as the mocked export measures primary and danger buttons', () => {
    expect(drawnHeight('md', shared.buttonPrimary)).toBe(50)
    expect(drawnHeight('md', shared.buttonSecondary)).toBe(50)
  })

  it('the hand-drawn secondary rows (shared.buttonBase + shared.buttonSecondary) match Button', () => {
    expect(chrome(shared.buttonBase, shared.buttonSecondary)).toBe(chrome(shared.buttonBase, shared.buttonPrimary))
  })
})
