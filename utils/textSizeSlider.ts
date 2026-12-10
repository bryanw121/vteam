import { TEXT_SIZE_OPTIONS } from '../constants/textSize'
import type { TextSizeId } from '../types'

/**
 * The text size slider's rules (#605), pure: which stop a finger at `x` on a track `width` wide is
 * nearest, and the stop a key moves to. Stops are TEXT_SIZE_OPTIONS in order, evenly spaced.
 */
export function stopAt(x: number, width: number, count = TEXT_SIZE_OPTIONS.length): number {
  if (!(width > 0) || count < 2) return 0
  const i = Math.round((Math.min(Math.max(x, 0), width) / width) * (count - 1))
  return Math.min(count - 1, Math.max(0, i))
}

export function sizeAt(index: number): TextSizeId {
  return TEXT_SIZE_OPTIONS[Math.min(TEXT_SIZE_OPTIONS.length - 1, Math.max(0, index))].id
}

export function indexOfSize(size: TextSizeId): number {
  return Math.max(0, TEXT_SIZE_OPTIONS.findIndex(o => o.id === size))
}

/** ← / ↓ one smaller, → / ↑ one bigger, Home / End the ends; anything else does nothing. */
export function keyStop(key: string, index: number, count = TEXT_SIZE_OPTIONS.length): number | null {
  switch (key) {
    case 'ArrowLeft': case 'ArrowDown': return Math.max(0, index - 1)
    case 'ArrowRight': case 'ArrowUp': return Math.min(count - 1, index + 1)
    case 'Home': return 0
    case 'End': return count - 1
    default: return null
  }
}
