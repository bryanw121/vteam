/**
 * When the app's own Back can use the browser's history (web).
 *
 * Expo Router writes `{ id }` into `history.state` for every entry it creates. An entry the app
 * pushed has an in-app entry before it, so Back can step to it; the entry a visit landed on (a
 * link, a reload of the first page) was replaced, not pushed, so Back there must go to the
 * screen's parent instead of leaving vteam.
 *
 * Why not `router.back()` on web: on wide web the tabs and settings share a Slot, not a stack, so
 * `router.back()` returned to the Slot's first route, Events, instead of the page the player
 * came from (Profile → Settings → Back landed on Events, Nov 28 2026).
 */
export function canStepBackInHistory(stateId: unknown, pushedIds: ReadonlySet<string>): boolean {
  return typeof stateId === 'string' && pushedIds.has(stateId)
}

/** Keep the newest `max` ids so the saved list can't grow without bound in a long-lived tab. */
export function rememberPushedId(ids: readonly string[], id: string, max = 500): string[] {
  const next = ids.filter(x => x !== id)
  next.push(id)
  return next.length > max ? next.slice(next.length - max) : next
}
