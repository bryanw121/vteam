import { LABEL_EM_PER_CHAR, MAX_RADIUS, radarGeometry } from '../utils/radarGeometry'

// #707: the Cheers chart cut "Passing" and "Serving" 11 px at every width. Every label's estimated
// box must sit inside the drawing, at any width and text size, and the chart keeps its old size
// when there is room.
const LABELS = ['Spiking', 'Blocking', 'Serving', 'Digging', 'Setting', 'Passing', 'Comm.']

function boxes(width: number, fontSize: number) {
  const g = radarGeometry({ width, height: 280, count: LABELS.length, labels: LABELS, fontSize })
  return LABELS.map((l, i) => {
    const { x, y } = g.point(g.labelR, i)
    const w = l.length * fontSize * LABEL_EM_PER_CHAR
    const a = g.anchor(i)
    const left = a === 'start' ? x : a === 'end' ? x - w : x - w / 2
    return { l, left, right: left + w, top: y - fontSize / 2, bottom: y + fontSize / 2, g }
  })
}

describe('radar chart geometry', () => {
  it.each([[224, 11], [280, 11], [224, 16], [280, 16], [180, 13]])('keeps every label inside a %ipx-wide drawing at %ipx text', (width, fontSize) => {
    for (const b of boxes(width, fontSize)) {
      expect(b.left).toBeGreaterThanOrEqual(0)
      expect(b.right).toBeLessThanOrEqual(width)
      expect(b.top).toBeGreaterThanOrEqual(0)
      expect(b.bottom).toBeLessThanOrEqual(280)
    }
  })

  it('anchors side labels outward and the top one in the middle', () => {
    const g = radarGeometry({ width: 280, height: 280, count: 7, labels: LABELS, fontSize: 11 })
    expect(g.anchor(0)).toBe('middle')
    expect(g.anchor(2)).toBe('start')
    expect(g.anchor(5)).toBe('end')
  })

  it('never draws bigger than before, and shrinks only as much as the labels need', () => {
    const roomy = radarGeometry({ width: 600, height: 280, count: 7, labels: LABELS, fontSize: 11 })
    expect(roomy.r).toBe(MAX_RADIUS)
    const tight = radarGeometry({ width: 224, height: 280, count: 7, labels: LABELS, fontSize: 11 })
    expect(tight.r).toBeGreaterThan(30)
    expect(tight.r).toBeLessThan(MAX_RADIUS)
  })
})
