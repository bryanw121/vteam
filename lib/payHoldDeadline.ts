import type { PaymentHoldRow } from '../types'
import { holdDeadline } from '../utils/payToJoin'

/**
 * Each hold's countdown end on this device (Dec 6 2026, `holdDeadline`): worked out the first time
 * the hold is seen and kept, in memory and on web in the tab's sessionStorage, so rereading the
 * hold, leaving the screen or reloading never moves the countdown. Keyed by the hold and its
 * server end, so a hold the server changes is worked out again.
 */
const KEY = 'vteam.payHoldDeadlines'
const deadlines = new Map<string, number>()

function load(): void {
  try {
    const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(KEY) : null
    if (raw) for (const [k, v] of JSON.parse(raw) as [string, number][]) deadlines.set(k, v)
  } catch { /* storage blocked: memory only */ }
}
load()

function save(): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(KEY, JSON.stringify([...deadlines].slice(-20)))
  } catch { /* storage blocked: memory only */ }
}

export function holdDeadlineFor(hold: Pick<PaymentHoldRow, 'id' | 'held_at' | 'expires_at'>, now: number): number {
  const key = `${hold.id}|${hold.expires_at}`
  const known = deadlines.get(key)
  if (known != null) return known
  const deadline = holdDeadline(hold, now)
  deadlines.set(key, deadline)
  save()
  return deadline
}

/** For tests. */
export function forgetHoldDeadlines(): void {
  deadlines.clear()
  save()
}
