import { toast } from './toast'
import { getSessionUser } from './sessionUser'
import { track } from './analytics'
import { ANALYTICS_EVENTS } from '../constants/analytics'

/**
 * The 5- and 1-minute banners for a held spot (#448), on whatever screen the player is on.
 * Module-level like `lib/toast`: the event screen registers a hold, leaving the screen keeps its
 * timers, and the hold being paid or released clears them. No read at startup: a hold made in an
 * earlier launch gets the push reminder (`remind_payment_holds()`) instead. A banner checks it
 * is still the same signed-in player when it fires.
 */
/** Banners at these many minutes left. */
export const PAY_REMINDER_MINUTES = [5, 1] as const

/** When each reminder is due, in ms from `now`; reminders already past are left out. */
export function reminderDelays(expiresAt: string, now: number): { minutes: number; inMs: number }[] {
  const end = Date.parse(expiresAt)
  return PAY_REMINDER_MINUTES
    .map(minutes => ({ minutes, inMs: end - minutes * 60_000 - now }))
    .filter(r => r.inMs > 0)
}

/** Kept here, not in constants/payCopy, so the first load doesn't carry the event screen's words. */
const reminderText = (minutes: number, title: string) => `${minutes} min left to pay for ${title}`

type Entry = { expiresAt: string; timers: ReturnType<typeof setTimeout>[] }
const entries = new Map<string, Entry>()

export function scheduleHoldReminders(holdId: string, expiresAt: string, title: string, onPay: () => void, userId: string | null = null): void {
  const existing = entries.get(holdId)
  if (existing?.expiresAt === expiresAt) return
  clearHoldReminders(holdId)
  const timers = reminderDelays(expiresAt, Date.now()).map(({ minutes, inMs }) => setTimeout(async () => {
    // Signed out or someone else signed in since: not their reminder. (Checked here rather than
    // cleared on sign-out, so this module stays out of the web first load.)
    if (userId && (await getSessionUser())?.id !== userId) { clearHoldReminders(holdId); return }
    track(ANALYTICS_EVENTS.payReminderShown, { minutes })
    toast.show({ variant: 'warning', message: reminderText(minutes, title), action: { label: 'Pay', onPress: onPay } })
  }, inMs))
  entries.set(holdId, { expiresAt, timers })
}

export function clearHoldReminders(holdId: string): void {
  entries.get(holdId)?.timers.forEach(clearTimeout)
  entries.delete(holdId)
}

/** Sign-out: nothing of the last account's may fire. */
export function clearAllHoldReminders(): void {
  for (const id of [...entries.keys()]) clearHoldReminders(id)
}

/** For tests. */
export function scheduledHoldIds(): string[] {
  return [...entries.keys()]
}
