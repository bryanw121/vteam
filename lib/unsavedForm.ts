/**
 * Whether a form on screen has something filled in that a restart would throw away. The app
 * restarts itself for an update (`lib/staleBuild`) and for light or dark (`lib/appearance`): on
 * phones both looked only at the keyboard, so a half-filled form with it down was lost (Dec 21 2026).
 * Forms report through `useLeaveForm`. No imports: both restarts load at launch.
 */
const open = new Set<string>()

/** A form (by its own id) started or stopped having unsaved work. */
export function setUnsavedForm(id: string, unsaved: boolean): void {
  if (unsaved) open.add(id)
  else open.delete(id)
}

export function hasUnsavedForm(): boolean {
  return open.size > 0
}
