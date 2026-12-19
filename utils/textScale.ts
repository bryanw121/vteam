import { StyleSheet } from 'react-native'
import type { StyleProp, TextStyle } from 'react-native'
import { theme } from '../constants/theme'
import { DEFAULT_TEXT_SIZE, MAX_TEXT_SCALE, TEXT_SIZE_OPTIONS } from '../constants/textSize'
import type { TextSizeId, WrappingRow } from '../types'

/** A stored value, or the default when it is missing or unknown. */
export function parseTextSize(raw: unknown): TextSizeId {
  return TEXT_SIZE_OPTIONS.some(o => o.id === raw) ? (raw as TextSizeId) : DEFAULT_TEXT_SIZE
}

export function textSizeScale(size: TextSizeId): number {
  return TEXT_SIZE_OPTIONS.find(o => o.id === size)?.scale ?? 1
}

/**
 * Browser text size as a multiplier: the root font size over the 16px default.
 * Chrome/Firefox "font size" settings change it; it is clamped to a sane range.
 */
export function browserTextScale(rootFontSizePx: number): number {
  if (!Number.isFinite(rootFontSizePx) || rootFontSizePx <= 0) return 1
  return Math.min(MAX_TEXT_SCALE, Math.max(0.75, rootFontSizePx / 16))
}

/**
 * How to render text for an in-app scale `app`, an OS/browser scale `os` and a
 * cap on their product.
 *
 * - Web: react-native-web emits fixed px, so the whole product goes into the
 *   font size: `factor = min(app × os, cap)`.
 * - Native: React Native multiplies by the OS scale itself (allowFontScaling),
 *   capped by `maxFontSizeMultiplier`. So the font size takes the in-app part and
 *   the OS part is capped to what is left: total = app × min(os, cap / app).
 */
export function textScaleFor(
  platform: 'web' | 'native',
  app: number,
  os: number,
  cap: number = MAX_TEXT_SCALE,
): { factor: number; maxFontSizeMultiplier: number } {
  if (platform === 'web') return { factor: Math.min(app * os, cap), maxFontSizeMultiplier: 0 }
  const factor = Math.min(app, cap)
  // RN reads a multiplier of exactly 1 as "no OS scaling"; below 1 means "no cap", so floor at 1.
  return { factor, maxFontSizeMultiplier: Math.max(1, cap / factor) }
}

const round = (n: number) => Math.round(n * 10) / 10

/**
 * The style with its own fontSize and lineHeight multiplied by `factor`, or the
 * same style when there is nothing to scale. Text without a fontSize inherits
 * its parent's (already scaled) size, so it is left alone. `minFontSize` is a
 * floor for any size at any factor, Default included: web inputs stay ≥16px so
 * iOS Safari doesn't zoom on focus (#641: the floor used to skip factor 1 and
 * fields that started under 16, so 25 of 85 phone fields zoomed the page).
 */
export function scaleTextStyle(
  style: StyleProp<TextStyle>,
  factor: number,
  minFontSize = 0,
): StyleProp<TextStyle> {
  if (factor === 1 && minFontSize <= 0) return style
  const flat = StyleSheet.flatten(style) as TextStyle | undefined
  if (!flat) return style
  const patch: { fontSize?: number; lineHeight?: number } = {}
  if (typeof flat.fontSize === 'number') {
    const scaled = Math.max(round(flat.fontSize * factor), minFontSize)
    if (scaled !== flat.fontSize) patch.fontSize = scaled
  }
  if (typeof flat.lineHeight === 'number') {
    // Follow the font: its final size over its own, or the factor for text that inherits its size.
    const ratio = typeof flat.fontSize === 'number' && flat.fontSize > 0
      ? (patch.fontSize ?? flat.fontSize) / flat.fontSize
      : factor
    if (ratio !== 1) patch.lineHeight = round(flat.lineHeight * ratio)
  }
  return Object.keys(patch).length ? [style, patch] : style
}

/**
 * Native only (Dec 4 2026): iOS clips glyphs that rise above a line box shorter than the font
 * (week strip dates and "Events" were cut off on iPhone while the web drew them whole). A
 * lineHeight under this share of the fontSize is raised to it.
 */
export const NATIVE_MIN_LINE_HEIGHT = 1.2

/** The style with its lineHeight raised to `NATIVE_MIN_LINE_HEIGHT` × fontSize when it is lower. */
export function withLineHeightFloor(style: StyleProp<TextStyle>): StyleProp<TextStyle> {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined
  if (!flat || typeof flat.fontSize !== 'number' || typeof flat.lineHeight !== 'number') return style
  const floor = round(flat.fontSize * NATIVE_MIN_LINE_HEIGHT)
  return flat.lineHeight >= floor ? style : [style, { lineHeight: floor }]
}

/**
 * Props for a Text cut to `numberOfLines` (Dec 4 2026, "I don't like the truncation"): on the
 * phone apps it first shrinks to fit, down to 80%, so a short label ("Filter", "Events", "10")
 * never ends in "…". The web ignores these props. A caller's own choice wins.
 */
export function fitInsteadOfTruncate(numberOfLines: number | undefined, adjusts: boolean | undefined, minScale: number | undefined) {
  if (!numberOfLines || adjusts === false) return { adjustsFontSizeToFit: adjusts, minimumFontScale: minScale }
  return { adjustsFontSizeToFit: true, minimumFontScale: minScale ?? 0.8 }
}

/** Outfit file per weight (theme.fonts): what a style without a fontFamily is drawn in (#385). */
const F = theme.fonts
export const FAMILY_BY_WEIGHT: Record<string, string> = {
  '100': F.body, '200': F.body, '300': F.body, '400': F.body, normal: F.body,
  '500': F.bodyMedium,
  '600': F.bodySemiBold,
  '700': F.bodyBold, bold: F.bodyBold,
  '800': F.display, '900': F.display,
}

/** How heavy each Outfit file is. */
const FACE_WEIGHT: Record<string, number> = {
  [F.body]: 400, [F.bodyMedium]: 500, [F.bodySemiBold]: 600, [F.displayMedium]: 600,
  [F.bodyBold]: 700, [F.displaySemiBold]: 700, [F.display]: 800,
}

function weightOf(w: TextStyle['fontWeight']): number | null {
  if (w == null) return null
  if (w === 'normal') return 400
  if (w === 'bold') return 700
  const n = Number(w)
  return Number.isFinite(n) ? n : null
}

/**
 * The Outfit file a style is drawn in (#385, Dec 4 2026).
 *
 * - No `fontFamily` and no inherited one: the file for its weight (a style that only set a
 *   size or weight used to fall back to the system font).
 * - A `fontWeight` heavier than the named (or inherited) Outfit file: the file for that
 *   weight. Each file is registered as its own one-face family, so iOS draws the named file
 *   exactly as it is while browsers fake the extra weight: `fonts.body` + `'700'` was bold on
 *   the web and regular in the iPhone app, and so was a bold word inside a regular sentence.
 * - Anything else is left alone (a lighter weight on a heavier file draws the file on both).
 *
 * `inherited` is the enclosing Text's file, for nested text; nested text without a heavier
 * weight keeps inheriting it.
 */
export function withDefaultFamily(style: StyleProp<TextStyle>, inherited: string | null = null): StyleProp<TextStyle> {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined
  const named = flat?.fontFamily ?? null
  const weight = weightOf(flat?.fontWeight)
  const current = named ?? inherited
  let family: string | null = null
  if (!current) family = FAMILY_BY_WEIGHT[String(weight ?? 400)] ?? FAMILY_BY_WEIGHT['400']
  else if (weight !== null && FACE_WEIGHT[current] !== undefined && weight > FACE_WEIGHT[current]) {
    family = FAMILY_BY_WEIGHT[String(weight)] ?? FAMILY_BY_WEIGHT[weight >= 800 ? '800' : '700']
  }
  if (!family || family === named) return style
  return style ? [style, { fontFamily: family }] : { fontFamily: family }
}

/** The file a Text resolves to, so its nested Text can tell when a weight needs a heavier one. */
export function resolvedFamily(style: StyleProp<TextStyle>, inherited: string | null = null): string | null {
  return (StyleSheet.flatten(withDefaultFamily(style, inherited)) as TextStyle | undefined)?.fontFamily ?? inherited
}

/** The row and words styles of `useWrappingRow`. At Default and smaller the row is what it always was: one line. */
export function wrappingRow(scale: number, words: number, fixed = 0): WrappingRow {
  if (scale <= 1) return { row: null, words: { flex: 1 } }
  return { row: { flexWrap: 'wrap' }, words: { flexGrow: 1, flexShrink: 1, flexBasis: Math.round(fixed + words * scale) } }
}
