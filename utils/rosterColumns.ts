/**
 * How many roster cards sit side by side on a game's People tab (#605).
 *
 * Narrow web draws two cards per row. On a 320-px phone, or a 390-px one at a large text size,
 * that left about 60 px for a name beside the avatar and the ⋯ menu, so a single word ran past
 * the card's edge. Two columns need about 360 px of room at the text size in use.
 */
export const ROSTER_TWO_COLUMN_MIN_WIDTH = 360

export function rosterTwoColumns(isNarrowWeb: boolean, windowWidth: number, textScale: number): boolean {
  if (!isNarrowWeb) return false
  return windowWidth / Math.max(1, textScale) >= ROSTER_TWO_COLUMN_MIN_WIDTH
}
