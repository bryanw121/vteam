// Pure rules for keep-mounted-flow.mjs (Dec 1 2026: closing a sheet on a phone browser flashed
// the screen, because the address write rebuilt every tab screen, and the sheet emptied before
// it slid away).

/** Share of the screen's elements that must survive an action. */
export const KEEP_SHARE = 0.9
/** A closing sheet may not shrink below this share of its open height before it leaves. */
export const CLOSE_MIN_HEIGHT = 0.8

/** One line when the screen was rebuilt by `action`, else null. */
export function remountFinding(action, marked, kept) {
  if (!marked) return `${action}: nothing to measure (no testIDs on screen)`
  return kept / marked >= KEEP_SHARE ? null
    : `${action}: the screen was rebuilt (${kept} of ${marked} elements kept); write the address with setTabAddress (lib/tabAddress)`
}

/** One line when the sheet emptied or shrank while closing, else null. `heights`: each frame's sheet height until it was gone. */
export function closeFinding(name, openHeight, heights) {
  if (!openHeight) return `${name}: the sheet wasn't open`
  const smallest = Math.min(...heights.filter(h => h != null), openHeight)
  return smallest >= openHeight * CLOSE_MIN_HEIGHT ? null
    : `${name}: the sheet shrank from ${Math.round(openHeight)} to ${Math.round(smallest)} px while closing (its content cleared before it slid away; BottomSheet keeps it with useKeepWhileClosing)`
}
