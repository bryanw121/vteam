// What scripts/shots/sheet-flow.mjs checks: BottomSheet is a centred dialog on desktop and a
// bottom sheet on phones. Pure, tested in sheets.test.mjs.

/** Sheets to open: where, and what to tap. One per kind of opener is enough: they all share BottomSheet. */
export const SHEET_CASES = [
  // The component itself, in the lab (app/ui-lab.tsx): every rule is checked here once.
  { name: 'component lab', path: '/ui-lab', open: '[data-testid="lab-open-sheet"]' },
  { name: 'outside session', path: '/', open: '[data-testid="external-session-card"]' },
  { name: 'hide from feed', path: '/', open: '[data-testid="feed-item-more"]' },
]

/** Pixels of slack for "centred" and "on the bottom edge". */
const SLACK = 24

/**
 * One line when the sheet is drawn wrong for its surface, else null.
 * Desktop: centred both ways, clear of the bottom edge, a dimmed backdrop, a Close button.
 * Phone: resting on the bottom edge.
 */
export function sheetFinding({ name, viewport, box, window, backdrop, close }) {
  if (!box) return `${name} (${viewport}): couldn't measure the sheet`
  const bottomGap = window.height - (box.y + box.height)
  if (viewport === 'phone') {
    return Math.abs(bottomGap) <= SLACK ? null : `${name} (phone): the sheet isn't on the bottom edge (${Math.round(bottomGap)} px above it)`
  }
  const problems = []
  const dx = Math.abs(box.x + box.width / 2 - window.width / 2)
  const dy = Math.abs(box.y + box.height / 2 - window.height / 2)
  if (dx > SLACK || dy > SLACK) problems.push(`not centred (${Math.round(dx)} px across, ${Math.round(dy)} px down)`)
  if (bottomGap < SLACK) problems.push('pinned to the bottom edge')
  if (!backdrop || /rgba\([^)]*,\s*0\)$|transparent/.test(backdrop)) problems.push('no dimmed backdrop')
  if (!close) problems.push('no Close button')
  return problems.length ? `${name} (desktop): ${problems.join(', ')}` : null
}
