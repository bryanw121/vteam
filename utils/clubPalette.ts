/**
 * Picking club colors (Dec 5 2026): the main colors of a picture, made readable, the standard set,
 * and swapping. Only the club editor loads this (the cards use utils/clubStyle).
 */
import { hexToRgb, isReadable } from './clubStyle'

/** The standard set, every one readable under white text. */
export const STANDARD_CLUB_COLORS: readonly string[] = [
  '#0F6E56', '#534AB7', '#993C1D', '#185FA5', '#993556',
  '#3B6D11', '#854F0B', '#0B6E8A', '#A32D2D', '#444441',
]

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase()
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4
  return [h / 6, s, l]
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255]
  const hue = (p: number, q: number, t: number) => {
    const tt = t < 0 ? t + 1 : t > 1 ? t - 1 : t
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255]
}

/** The same hue, darkened just enough for white text to read on it. */
export function darkenToReadable(hex: string): string {
  if (isReadable(hex)) return hex.toUpperCase()
  const [h, s, l0] = rgbToHsl(...hexToRgb(hex))
  for (let l = l0; l > 0; l -= 0.01) {
    const out = rgbToHex(...hslToRgb(h, s, l))
    if (isReadable(out)) return out
  }
  return '#000000'
}

/** Saturation of a color, 0 (gray) to 1. */
function saturation(r: number, g: number, b: number): number {
  return rgbToHsl(r, g, b)[1]
}

/**
 * The main colors of a picture, most common first, each made readable: `rgba` is the picture's
 * pixels (4 numbers each), any size (the caller shrinks it). Grays, white and near-black, and
 * see-through pixels are left out; colors close to one already picked are merged.
 */
export function paletteFromPixels(rgba: ArrayLike<number>, max = 5): string[] {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>()
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2], a = rgba[i + 3]
    if (a < 128) continue
    const [, s, l] = rgbToHsl(r, g, b)
    if (s < 0.18 || l > 0.92 || l < 0.06) continue
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
    bucket.n += 1; bucket.r += r; bucket.g += g; bucket.b += b
    buckets.set(key, bucket)
  }
  const ranked = [...buckets.values()].sort((x, y) => y.n - x.n)
  const total = ranked.reduce((sum, x) => sum + x.n, 0)
  const picked: [number, number, number][] = []
  for (const x of ranked) {
    if (x.n < total * 0.02) break
    const c: [number, number, number] = [x.r / x.n, x.g / x.n, x.b / x.n]
    if (picked.some(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < 60)) continue
    if (saturation(...c) < 0.18) continue
    picked.push(c)
    if (picked.length >= max) break
  }
  const out: string[] = []
  for (const c of picked) {
    const hex = darkenToReadable(rgbToHex(...c))
    if (!out.includes(hex)) out.push(hex)
  }
  return out
}

/** Swap two colors (tap one, tap another). Out-of-range indexes change nothing. */
export function swapColors(colors: string[], a: number, b: number): string[] {
  if (a === b || a < 0 || b < 0 || a >= colors.length || b >= colors.length) return colors
  const next = [...colors]
  ;[next[a], next[b]] = [next[b], next[a]]
  return next
}
