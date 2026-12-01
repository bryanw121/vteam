/**
 * Swipe a sheet down to close it (Nov 30 2026: every sheet drew a grab bar, and dragging it did
 * nothing). Pure rules for `hooks/useSheetDrag`, tested in `__tests__/sheetDrag.test.ts`.
 */

/** Pixels a finger must move before the grab bar claims the gesture (a tap stays a tap). */
export const SHEET_DRAG_START = 6
/** Dragged this far down, the sheet closes on release. */
export const SHEET_DISMISS_DISTANCE = 96
/** Or flicked down this fast (px per ms), however short the drag. */
export const SHEET_DISMISS_VELOCITY = 0.6

/** Whether a move is the start of a downward drag: mostly vertical and pointing down. */
export function startsSheetDrag(dx: number, dy: number): boolean {
  return dy > SHEET_DRAG_START && Math.abs(dy) > Math.abs(dx)
}

/** How far the sheet follows the finger: down freely, up not at all (it's already open). */
export function sheetOffset(dy: number): number {
  return Math.max(0, dy)
}

/** On release: close, or spring back. */
export function shouldDismissSheet(dy: number, vy: number): boolean {
  return dy >= SHEET_DISMISS_DISTANCE || (dy > SHEET_DRAG_START && vy >= SHEET_DISMISS_VELOCITY)
}
