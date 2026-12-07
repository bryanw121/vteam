// Every iPhone screen size still in use, in points (CSS pixels in Safari), smallest first.
export const IPHONES = [
  { name: 'iPhone SE (1st gen)', width: 320, height: 568 },
  { name: 'iPhone SE (2nd-3rd gen)', width: 375, height: 667 },
  { name: 'iPhone 13 mini', width: 375, height: 812 },
  { name: 'iPhone 14', width: 390, height: 844 },
  { name: 'iPhone 16', width: 393, height: 852 },
  { name: 'iPhone 16 Pro', width: 402, height: 874 },
  { name: 'iPhone 16 Plus', width: 430, height: 932 },
  { name: 'iPhone 16 Pro Max', width: 440, height: 956 },
]

/** The narrowest a day in the Events strip may be drawn before its date is unreadable. */
export const MIN_DAY_WIDTH = 40

/**
 * What is wrong with the top of Events at one size (pure, for the flow and its tests).
 * @param {string} label
 * @param {{ viewport: number, pageWidth: number, pills: { id: string, right?: number }[], strip: { left: number, right: number } | null, days: { id: string, left: number, right: number, width: number, clipped: boolean }[] }} m
 * @returns {string[]}
 */
export function topProblems(label, m) {
  const out = []
  if (m.pageWidth > m.viewport + 1) out.push(`${label}: the page is ${m.pageWidth - m.viewport}px wider than the screen`)
  for (const p of m.pills) {
    if (p.right == null) out.push(`${label}: ${p.id} is missing`)
    else if (p.right > m.viewport + 1) out.push(`${label}: ${p.id} runs ${Math.round(p.right - m.viewport)}px past the screen`)
  }
  if (!m.strip) { out.push(`${label}: the day strip is missing`); return out }
  for (const d of m.days) {
    const onScreen = d.right > m.strip.left && d.left < Math.min(m.strip.right, m.viewport)
    if (!onScreen) continue
    if (d.width < MIN_DAY_WIDTH) out.push(`${label}: ${d.id} is squeezed to ${Math.round(d.width)}px`)
    if (d.clipped) out.push(`${label}: ${d.id} cuts off its text`)
  }
  return out
}
