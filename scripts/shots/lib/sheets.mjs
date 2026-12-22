// What scripts/shots/sheet-flow.mjs checks: BottomSheet is a centred dialog on desktop and a
// bottom sheet on phones. Pure, tested in sheets.test.mjs.

/** Sheets to open: where, and what to tap. One per kind of opener is enough: they all share BottomSheet. */
export const SHEET_CASES = [
  // The component itself, in the lab (app/ui-lab.tsx): every rule is checked here once.
  { name: 'component lab', path: '/ui-lab', open: '[data-testid="lab-open-sheet"]' },
  { name: 'outside session', path: '/', open: '[data-testid="external-session-card"]' },
  { name: 'hide from feed', path: '/', open: '[data-testid="feed-item-more"]' },
]

/**
 * Sheets tall enough to run off a phone (Dec 21 2026: a poll with five choices started 113 px above
 * the top of the screen, title and question gone, with nothing to scroll). `taps` are test ids tapped
 * in order; `times` repeats the last one. `{…}` in a path is an event of the fixtures.
 */
export const FIT_CASES = [
  { name: 'poll with 5 choices', path: '/club/{club}', taps: ['club-new-poll', 'poll-add-option'], times: 3 },
  { name: 'filter', path: '/', taps: ['feed-filter-button'] },
  { name: 'days', path: '/', taps: ['day-pill'] },
  { name: 'send a game', path: '/event/{sundaySand}', taps: ['event-share-button'] },
  { name: 'leave', path: '/event/{fridayNight}', taps: ['leave-event'] },
  { name: 'team pass', path: '/event/{teamOpen}', taps: ['join-event'] },
  { name: 'find a team', path: '/find-a-team/shots-program-4', taps: ['free-agent-start'] },
  { name: 'city', path: '/', taps: ['feed-city'] },
  { name: 'hide from feed', path: '/', taps: ['feed-item-more'] },
  { name: 'host or book', path: '/', taps: ['create-menu-button'] },
]
export const FIT_SIZES = ['default', 'largest']
export const FIT_PHONES = [{ width: 390, height: 844 }, { width: 360, height: 640 }]
/** A strip of the dimmed page stays above the tallest sheet, to see and to tap. */
const DIM_ABOVE = 24

/**
 * One line when a phone sheet doesn't fit its window, else null: a strip of page above it, its grab
 * bar on screen, its first line whole, resting on the bottom edge, and its last control reachable by scrolling.
 */
export function sheetFitFinding({ name, box, grabber, last, window, cutLine = null }) {
  if (!box) return `${name}: couldn't measure the sheet`
  const problems = []
  if (box.y < DIM_ABOVE) problems.push(`starts at ${Math.round(box.y)} px, so ${box.y < 0 ? 'its top is off the screen' : 'no page shows above it'}`)
  if (!grabber || grabber.y < 0) problems.push("its grab bar and title can't be reached")
  if (cutLine) problems.push(`"${cutLine}" is cut off under the title`)
  if (Math.abs(window.height - (box.y + box.height)) > 2) problems.push("doesn't rest on the bottom edge")
  if (last && (last.y < box.y - 1 || last.y + last.height > window.height + 1)) problems.push("its last control can't be scrolled into view")
  return problems.length ? `${name}: ${problems.join(', ')}` : null
}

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
