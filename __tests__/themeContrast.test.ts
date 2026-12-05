import { CLUB_TILE_COLORS, darkColors, lightColors } from '../constants/theme'
import { DOCUMENT_BACKGROUND } from '../constants/colorScheme'
import { TEAM_COLORS_DARK, TEAM_COLORS_LIGHT } from '../constants/events'

// Every text colour of both palettes stays readable (WCAG AA, 4.5:1) on the
// surfaces it sits on, and white text on the saturated fills.

function luminance(hex: string): number {
  const h = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** `color` + a two-hex-digit alpha, drawn over `under`. */
function tint(color: string, alpha: string, under: string): string {
  const a = parseInt(alpha, 16) / 255
  const ch = (hex: string, i: number) => parseInt(hex.replace('#', '').slice(i, i + 2), 16)
  return '#' + [0, 2, 4].map(i => Math.round(ch(color, i) * a + ch(under, i) * (1 - a)).toString(16).padStart(2, '0')).join('')
}

const TEXT = ['text', 'subtext', 'subtextStrong', 'primaryText', 'error', 'warning', 'success', 'warm', 'hot', 'cool'] as const
const SURFACES = ['background', 'card', 'primarySoft'] as const
// venmo: the Pay via Venmo button (Dec 3 2026: Venmo's own #008CFF was 3.4:1 with white).
const WHITE_ON = ['primary', 'coverOpen', 'coverTournament', 'dangerFill', 'venmo'] as const

describe.each([
  ['light', lightColors, TEAM_COLORS_LIGHT],
  ['dark', darkColors, TEAM_COLORS_DARK],
] as const)('%s palette', (_name, colors, teamColors) => {
  // Team colours are text too (team names on People and Cheers): Dec 5 2026, the red team's name
  // was 3.1:1 and the only contrast finding axe still had on phones (#528).
  it.each(teamColors.flatMap(c => (['background', 'card'] as const).map(s => [c, s] as const)))('team colour %s on %s is at least 4.5:1', (color, surface) => {
    expect(contrast(color, colors[surface])).toBeGreaterThanOrEqual(4.5)
  })

  it.each(TEXT.flatMap(t => SURFACES.map(s => [t, s] as const)))('%s on %s is at least 4.5:1', (text, surface) => {
    expect(contrast(colors[text], colors[surface])).toBeGreaterThanOrEqual(4.5)
  })

  // Coloured chips and pills draw their text on a tint of the same colour (`color + '1A'` / `'1F'`)
  // over the page: the event page's fact chips, spots-left pill, icon tiles.
  it.each(TEXT.flatMap(t => (['1A', '1F'] as const).map(a => [t, a] as const)))('%s on its own %s tint over the page is at least 4.5:1', (text, alpha) => {
    expect(contrast(colors[text], tint(colors[text], alpha, colors.background))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(WHITE_ON)('white on %s is at least 4.5:1', fill => {
    expect(contrast(colors.white, colors[fill])).toBeGreaterThanOrEqual(4.5)
  })

  it('the time pill label reads on the pill', () => {
    expect(contrast(colors.timeInk, colors.time)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(colors.timeText, colors.time)).toBeGreaterThanOrEqual(4.5)
  })

  it('the tab bar labels read on the nav pill', () => {
    expect(contrast(colors.navInk, colors.navPill)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(colors.primaryText, colors.navPill)).toBeGreaterThanOrEqual(4.5)
  })
})

it('the page background before the app loads matches each palette', () => {
  expect(DOCUMENT_BACKGROUND.light).toBe(lightColors.background)
  expect(DOCUMENT_BACKGROUND.dark).toBe(darkColors.background)
})

it('both palettes have every token', () => {
  expect(Object.keys(darkColors).sort()).toEqual(Object.keys(lightColors).sort())
})

test.each([...CLUB_TILE_COLORS])('white text on the club and tournament cover fill %s reads at 4.5:1', fill => {
  expect(contrast('#FFFFFF', fill)).toBeGreaterThanOrEqual(4.5)
})
