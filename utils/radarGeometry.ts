/**
 * Where a radar chart's spokes and labels go so every label stays inside the drawing (#707).
 * The drawing clips what runs past it, and side labels are anchored outward, so the chart's
 * radius is whatever is left after the widest label (estimated from its length and the font
 * size) fits between the label ring and the edge. Pure; CheerRadarChart draws with it.
 */

/** Average glyph width of the semibold label face, in em, rounded up so estimates err wide. */
export const LABEL_EM_PER_CHAR = 0.56
/** Gap between the outer ring and the label ring. */
const LABEL_GAP = 26
/** Room kept between a label and the drawing's edge. */
const EDGE = 4
/** The radius the chart is drawn at when nothing limits it (the size it had before #707). */
export const MAX_RADIUS = 88

export type RadarGeometry = {
  cx: number
  cy: number
  /** Radius of the outer ring (a value of 1). */
  r: number
  /** Radius the labels are placed on. */
  labelR: number
  point: (radius: number, i: number) => { x: number; y: number }
  anchor: (i: number) => 'start' | 'middle' | 'end'
}

export function radarGeometry(o: { width: number; height: number; count: number; labels: readonly string[]; fontSize: number }): RadarGeometry {
  const cx = o.width / 2
  const cy = o.height / 2
  const angle = (i: number) => (2 * Math.PI * i / o.count) - Math.PI / 2
  const anchor = (i: number): 'start' | 'middle' | 'end' => {
    const c = Math.cos(angle(i))
    return c > 0.15 ? 'start' : c < -0.15 ? 'end' : 'middle'
  }
  // The largest label ring that keeps every label inside: side labels grow outward from their
  // point, middle ones grow both ways, and every label is a line tall.
  let labelR = MAX_RADIUS + LABEL_GAP
  for (let i = 0; i < o.count; i++) {
    const w = (o.labels[i] ?? '').length * o.fontSize * LABEL_EM_PER_CHAR
    const c = Math.abs(Math.cos(angle(i)))
    const s = Math.abs(Math.sin(angle(i)))
    const a = anchor(i)
    const across = a === 'middle' ? w / 2 : w
    if (c > 0.001) labelR = Math.min(labelR, (cx - EDGE - across) / c)
    if (s > 0.001) labelR = Math.min(labelR, (cy - EDGE - o.fontSize / 2) / s)
  }
  labelR = Math.max(0, labelR)
  const r = Math.max(0, Math.min(MAX_RADIUS, labelR - LABEL_GAP))
  const point = (radius: number, i: number) => ({ x: cx + radius * Math.cos(angle(i)), y: cy + radius * Math.sin(angle(i)) })
  return { cx, cy, r, labelR: r + LABEL_GAP, point, anchor }
}
