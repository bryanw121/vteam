import { toast } from './toast'
import { track } from './analytics'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import { PAY_COPY } from '../constants/copy'
import { reminderDelays } from '../utils/payToJoin'

/**
 * The 5- and 1-minute banners for a held spot (#448), on whatever screen the player is on.
 * Module-level like `lib/toast`: the event screen registers a hold, leaving the screen keeps its
 * timers, and the hold being paid or released clears them. No read at startup: a hold made in an
 * earlier launch gets the push reminder (`remind_payment_holds()`) instead.
 */
type Entry = { expiresAt: string; timers: ReturnType<typeof setTimeout>[] }
const entries = new Map<string, Entry>()

export function scheduleHoldReminders(holdId: string, expiresAt: string, title: string, onPay: () => void): void {
  const existing = entries.get(holdId)
  if (existing?.expiresAt === expiresAt) return
  clearHoldReminders(holdId)
  const timers = reminderDelays(expiresAt, Date.now()).map(({ minutes, inMs }) => setTimeout(() => {
    track(ANALYTICS_EVENTS.payReminderShown, { minutes })
    toast.show({ variant: 'warning', message: PAY_COPY.reminder(minutes, title), action: { label: PAY_COPY.reminderAction, onPress: onPay } })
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
